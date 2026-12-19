use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::time::Duration;

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use tauri::plugin::{Builder, PluginHandle, TauriPlugin};
use tauri::{AppHandle, Emitter, Manager, Runtime};

use crate::error::{AppError, AppResult};
use crate::updater::{
    cleanup_stale_apks, compute_progress_percent, current_platform_label, is_newer_version,
    verify_sha256_file, AndroidUpdateManifest, UpdateCheckResult, UpdateProgressEvent,
    UpdaterState, ANDROID_MANIFEST_URL, ANDROID_UPDATES_DIR, CHECK_TIMEOUT_SECS,
    DOWNLOAD_CONNECT_TIMEOUT_SECS, GITHUB_RELEASES_URL, UPDATE_PROGRESS_EVENT,
};

/// Android 原生安装与权限桥接句柄
pub struct AndroidUpdaterBridge<R: Runtime>(PluginHandle<R>);

#[derive(Debug, Deserialize)]
struct PermissionStatusResponse {
    granted: bool,
}

#[derive(Debug, Serialize)]
struct InstallApkPayload {
    path: String,
}

/// 初始化轻量 Android 更新器插件，注册 `io.github.nibdown.app.AppUpdaterPlugin`
pub fn init_plugin<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("nibdown-android-updater")
        .setup(|app, api| {
            let handle = api.register_android_plugin("io.github.nibdown.app", "AppUpdaterPlugin")?;
            app.manage(AndroidUpdaterBridge(handle));
            Ok(())
        })
        .build()
}

/// 返回 Android 更新 APK 缓存目录（`<app_cache_dir>/updates`）
fn resolve_updates_cache_dir(app: &AppHandle) -> AppResult<PathBuf> {
    let base = app
        .path()
        .app_cache_dir()
        .map_err(|err| AppError::Internal(format!("无法获取应用缓存目录: {err}")))?;
    Ok(base.join(ANDROID_UPDATES_DIR))
}

/// 检查 Android 正式版更新清单
pub async fn check_for_update(app: &AppHandle) -> AppResult<UpdateCheckResult> {
    let current_version = app.package_info().version.to_string();
    let state = app.state::<UpdaterState>();

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(CHECK_TIMEOUT_SECS))
        .build()
        .map_err(|err| AppError::Updater(format!("初始化网络客户端失败: {err}")))?;

    let response = client
        .get(ANDROID_MANIFEST_URL)
        .send()
        .await
        .map_err(|err| AppError::Updater(format!("检查更新失败: {err}")))?;

    if !response.status().is_success() {
        return Err(AppError::Updater(format!(
            "检查更新服务返回异常状态: {}",
            response.status()
        )));
    }

    let manifest = response
        .json::<AndroidUpdateManifest>()
        .await
        .map_err(|err| AppError::Updater(format!("解析 Android 更新清单失败: {err}")))?;

    let available = is_newer_version(&current_version, &manifest.version);
    if available {
        let mut cached = state
            .android_manifest
            .lock()
            .map_err(|_| AppError::Internal("更新状态锁已损坏".to_string()))?;
        *cached = Some(manifest.clone());
    }

    Ok(UpdateCheckResult {
        current_version,
        available,
        version: available.then_some(manifest.version),
        notes: available.then_some(manifest.notes).flatten(),
        pub_date: available.then_some(manifest.pub_date).flatten(),
        release_url: GITHUB_RELEASES_URL.to_string(),
        can_auto_install: true,
        size_bytes: available.then_some(manifest.size),
        version_code: available.then_some(manifest.version_code),
        platform: current_platform_label(),
    })
}

/// 流式下载 Android APK 至应用缓存目录，校验 SHA-256 并在失败/取消时清理临时文件
pub async fn download_update(app: &AppHandle) -> AppResult<()> {
    let state = app.state::<UpdaterState>();
    let cancel_token = state.begin_download_token()?;

    let manifest = {
        let guard = state
            .android_manifest
            .lock()
            .map_err(|_| AppError::Internal("更新状态锁已损坏".to_string()))?;
        guard
            .clone()
            .ok_or_else(|| AppError::Updater("没有可下载的更新，请重新检查更新".to_string()))?
    };

    let updates_dir = resolve_updates_cache_dir(app)?;
    std::fs::create_dir_all(&updates_dir)?;
    let _ = cleanup_stale_apks(&updates_dir, None);

    let safe_version = manifest
        .version
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '.' || *c == '-')
        .collect::<String>();
    let final_filename = format!("Nibdown_{safe_version}.apk");
    let final_path = updates_dir.join(&final_filename);
    let part_path = updates_dir.join(format!("{final_filename}.part"));

    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(DOWNLOAD_CONNECT_TIMEOUT_SECS))
        .build()
        .map_err(|err| AppError::Updater(format!("初始化下载客户端失败: {err}")))?;

    let response = client
        .get(&manifest.url)
        .send()
        .await
        .map_err(|err| AppError::Updater(format!("下载更新包失败: {err}")))?;

    if !response.status().is_success() {
        return Err(AppError::Updater(format!(
            "下载服务器返回异常状态: {}",
            response.status()
        )));
    }

    let total_bytes = response.content_length().or(Some(manifest.size));
    let mut file = std::fs::File::create(&part_path)?;
    let mut stream = response.bytes_stream();
    let mut downloaded_bytes: u64 = 0;

    while let Some(chunk_res) = stream.next().await {
        if cancel_token.load(Ordering::SeqCst) {
            drop(file);
            let _ = std::fs::remove_file(&part_path);
            return Err(AppError::UpdateCancelled);
        }
        let chunk = chunk_res.map_err(|err| {
            let _ = std::fs::remove_file(&part_path);
            AppError::Updater(format!("读取更新包数据失败: {err}"))
        })?;
        file.write_all(&chunk).map_err(|err| {
            let _ = std::fs::remove_file(&part_path);
            AppError::Io(err)
        })?;
        downloaded_bytes = downloaded_bytes.saturating_add(chunk.len() as u64);
        let _ = app.emit(
            UPDATE_PROGRESS_EVENT,
            UpdateProgressEvent {
                downloaded_bytes,
                total_bytes,
                percent: compute_progress_percent(downloaded_bytes, total_bytes),
            },
        );
    }

    file.flush()?;
    drop(file);

    if cancel_token.load(Ordering::SeqCst) {
        let _ = std::fs::remove_file(&part_path);
        return Err(AppError::UpdateCancelled);
    }

    if let Err(err) = verify_sha256_file(&part_path, &manifest.sha256) {
        let _ = std::fs::remove_file(&part_path);
        return Err(err);
    }

    if final_path.exists() {
        let _ = std::fs::remove_file(&final_path);
    }
    std::fs::rename(&part_path, &final_path)?;

    let mut downloaded = state
        .android_downloaded_apk
        .lock()
        .map_err(|_| AppError::Internal("更新状态锁已损坏".to_string()))?;
    *downloaded = Some(final_path);
    Ok(())
}

/// 检查当前 Android 应用是否已获准安装未知来源 APK
pub fn can_install_apk(app: &AppHandle) -> AppResult<bool> {
    let bridge = app.state::<AndroidUpdaterBridge<tauri::Wry>>();
    let response: PermissionStatusResponse = bridge
        .0
        .run_mobile_plugin("canRequestPackageInstalls", ())
        .map_err(|err| AppError::Updater(format!("检查安装权限失败: {err}")))?;
    Ok(response.granted)
}

/// 打开 Android 系统「安装未知应用」权限设置页面
pub fn open_install_permission_settings(app: &AppHandle) -> AppResult<()> {
    let bridge = app.state::<AndroidUpdaterBridge<tauri::Wry>>();
    bridge
        .0
        .run_mobile_plugin::<serde_json::Value>("openUnknownSourcesSettings", ())
        .map_err(|err| AppError::Updater(format!("打开系统安装权限设置失败: {err}")))?;
    Ok(())
}

/// 调用 Android 系统安装器安装已完成 SHA-256 校验的缓存 APK
pub fn install_downloaded_apk(app: &AppHandle) -> AppResult<()> {
    let state = app.state::<UpdaterState>();
    let apk_path = {
        let guard = state
            .android_downloaded_apk
            .lock()
            .map_err(|_| AppError::Internal("更新状态锁已损坏".to_string()))?;
        guard
            .clone()
            .ok_or_else(|| AppError::Updater("尚未下载已校验的 APK 安装包".to_string()))?
    };

    if !apk_path.exists() {
        return Err(AppError::NotFound(apk_path.display().to_string()));
    }

    let bridge = app.state::<AndroidUpdaterBridge<tauri::Wry>>();
    bridge
        .0
        .run_mobile_plugin::<serde_json::Value>(
            "installApk",
            InstallApkPayload {
                path: apk_path.to_string_lossy().into_owned(),
            },
        )
        .map_err(|err| AppError::Updater(format!("调起系统安装器失败: {err}")))?;
    Ok(())
}
