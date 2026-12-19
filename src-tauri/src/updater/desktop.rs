use std::sync::atomic::Ordering;
use std::time::Duration;

use serde::Deserialize;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::error::{AppError, AppResult};
use crate::updater::{
    compute_progress_percent, current_platform_label, is_newer_version, UpdateCheckResult,
    UpdateProgressEvent, UpdaterState, CHECK_TIMEOUT_SECS, DESKTOP_MANIFEST_URL,
    GITHUB_RELEASES_URL, UPDATE_PROGRESS_EVENT,
};

/// 桌面端待下载或待安装的更新对象缓存
pub struct PendingDesktopUpdate {
    pub update: Option<Update>,
    pub downloaded_bytes: Option<Vec<u8>>,
}

/// 桌面端 `latest.json` 精简结构（仅在未配置公钥或非 AppImage Linux 降级检查时使用）
#[derive(Debug, Deserialize)]
struct DesktopManifestSummary {
    version: String,
    #[serde(default)]
    notes: Option<String>,
    #[serde(default)]
    pub_date: Option<String>,
}

/// 判断当前 Linux 运行实例是否为 AppImage（仅 AppImage 支持原地自更新）
pub fn is_linux_non_appimage() -> bool {
    if !cfg!(target_os = "linux") {
        return false;
    }
    std::env::var_os("APPIMAGE")
        .filter(|value| !value.is_empty())
        .is_none()
}

/// 检查 `tauri.conf.json` 的 `plugins.updater.pubkey` 是否已填入正式公钥
fn has_updater_pubkey(app: &AppHandle) -> bool {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|value| value.get("pubkey"))
        .and_then(|value| value.as_str())
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false)
}

/// 通过 `reqwest` 直接读取正式版 `latest.json`（用于非 AppImage Linux 仅提示更新）
async fn fetch_desktop_manifest_summary() -> AppResult<DesktopManifestSummary> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(CHECK_TIMEOUT_SECS))
        .build()
        .map_err(|err| AppError::Updater(format!("初始化更新请求客户端失败: {err}")))?;
    let response = client
        .get(DESKTOP_MANIFEST_URL)
        .send()
        .await
        .map_err(|err| AppError::Updater(format!("检查更新失败: {err}")))?;
    if !response.status().is_success() {
        return Err(AppError::Updater(format!(
            "检查更新服务返回异常状态: {}",
            response.status()
        )));
    }
    response
        .json::<DesktopManifestSummary>()
        .await
        .map_err(|err| AppError::Updater(format!("解析更新清单失败: {err}")))
}

/// 执行桌面端正式版更新检查
pub async fn check_for_update(app: &AppHandle) -> AppResult<UpdateCheckResult> {
    let current_version = app.package_info().version.to_string();
    let state = app.state::<UpdaterState>();

    // 清空上一轮缓存的更新包
    if let Ok(mut pending) = state.desktop_pending.lock() {
        *pending = None;
    }

    // 非 AppImage 的 Linux 包（.deb / .rpm）不支持原地更新，仅检查版本并引导手动下载
    if is_linux_non_appimage() {
        let summary = fetch_desktop_manifest_summary().await?;
        let available = is_newer_version(&current_version, &summary.version);
        return Ok(UpdateCheckResult {
            current_version,
            available,
            version: available.then_some(summary.version),
            notes: available.then_some(summary.notes).flatten(),
            pub_date: available.then_some(summary.pub_date).flatten(),
            release_url: GITHUB_RELEASES_URL.to_string(),
            can_auto_install: false,
            size_bytes: None,
            version_code: None,
            platform: current_platform_label(),
        });
    }

    if !has_updater_pubkey(app) {
        return Err(AppError::UpdateNotConfigured);
    }

    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(CHECK_TIMEOUT_SECS))
        .build()
        .map_err(|err| AppError::Updater(format!("初始化更新器失败: {err}")))?;

    let found = updater
        .check()
        .await
        .map_err(|err| AppError::Updater(format!("检查更新失败: {err}")))?;

    match found {
        Some(update) if is_newer_version(&current_version, &update.version) => {
            let result = UpdateCheckResult {
                current_version,
                available: true,
                version: Some(update.version.clone()),
                notes: update.body.clone(),
                pub_date: update.date.map(|d| d.to_string()),
                release_url: GITHUB_RELEASES_URL.to_string(),
                can_auto_install: true,
                size_bytes: None,
                version_code: None,
                platform: current_platform_label(),
            };
            let mut pending = state
                .desktop_pending
                .lock()
                .map_err(|_| AppError::Internal("更新状态锁已损坏".to_string()))?;
            *pending = Some(PendingDesktopUpdate {
                update: Some(update),
                downloaded_bytes: None,
            });
            Ok(result)
        }
        _ => Ok(UpdateCheckResult {
            current_version,
            available: false,
            version: None,
            notes: None,
            pub_date: None,
            release_url: GITHUB_RELEASES_URL.to_string(),
            can_auto_install: true,
            size_bytes: None,
            version_code: None,
            platform: current_platform_label(),
        }),
    }
}

/// 下载并验签缓存中的桌面端更新包（通过事件向前端报告进度，支持取消）
pub async fn download_update(app: &AppHandle) -> AppResult<()> {
    let state = app.state::<UpdaterState>();
    let cancel_token = state.begin_download_token()?;

    let update = {
        let mut pending = state
            .desktop_pending
            .lock()
            .map_err(|_| AppError::Internal("更新状态锁已损坏".to_string()))?;
        pending
            .as_mut()
            .and_then(|item| item.update.take())
            .ok_or_else(|| AppError::Updater("没有可下载的更新，请重新检查更新".to_string()))?
    };

    let mut downloaded_bytes: u64 = 0;
    let emit_handle = app.clone();
    let cancel_for_chunk = cancel_token.clone();
    let download_result = update
        .download(
            move |chunk_len, content_len| {
                if cancel_for_chunk.load(Ordering::SeqCst) {
                    return;
                }
                downloaded_bytes = downloaded_bytes.saturating_add(chunk_len as u64);
                let _ = emit_handle.emit(
                    UPDATE_PROGRESS_EVENT,
                    UpdateProgressEvent {
                        downloaded_bytes,
                        total_bytes: content_len,
                        percent: compute_progress_percent(downloaded_bytes, content_len),
                    },
                );
            },
            || {},
        )
        .await;

    let cancelled = cancel_token.load(Ordering::SeqCst);
    match download_result {
        Ok(bytes) if !cancelled => {
            let mut pending = state
                .desktop_pending
                .lock()
                .map_err(|_| AppError::Internal("更新状态锁已损坏".to_string()))?;
            *pending = Some(PendingDesktopUpdate {
                update: Some(update),
                downloaded_bytes: Some(bytes),
            });
            Ok(())
        }
        _ => {
            // 取消或失败时放回 update 句柄，便于用户重试下载
            let mut pending = state
                .desktop_pending
                .lock()
                .map_err(|_| AppError::Internal("更新状态锁已损坏".to_string()))?;
            *pending = Some(PendingDesktopUpdate {
                update: Some(update),
                downloaded_bytes: None,
            });
            if cancelled {
                Err(AppError::UpdateCancelled)
            } else {
                Err(AppError::Updater(
                    download_result
                        .err()
                        .map(|err| format!("下载或验签更新包失败: {err}"))
                        .unwrap_or_else(|| "下载更新包失败".to_string()),
                ))
            }
        }
    }
}

/// 应用已下载验签的更新包并重启桌面端应用（debug 模式拒绝覆盖自身）
pub fn install_and_restart(app: &AppHandle) -> AppResult<()> {
    if cfg!(debug_assertions) {
        return Err(AppError::UpdateNotSupported(
            "开发调试模式不支持覆盖安装更新".to_string(),
        ));
    }

    let state = app.state::<UpdaterState>();
    let (update, bytes) = {
        let mut pending = state
            .desktop_pending
            .lock()
            .map_err(|_| AppError::Internal("更新状态锁已损坏".to_string()))?;
        let item = pending
            .take()
            .ok_or_else(|| AppError::Updater("尚未下载更新包，无法安装".to_string()))?;
        let update = item
            .update
            .ok_or_else(|| AppError::Updater("更新句柄已失效，请重新检查更新".to_string()))?;
        let bytes = item
            .downloaded_bytes
            .ok_or_else(|| AppError::Updater("尚未完成更新包下载，无法安装".to_string()))?;
        (update, bytes)
    };

    update
        .install(bytes)
        .map_err(|err| AppError::Updater(format!("安装更新失败: {err}")))?;
    app.restart();
}
