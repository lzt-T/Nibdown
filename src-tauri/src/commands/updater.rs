use tauri::{AppHandle, State};

use crate::error::{AppError, AppResult};
use crate::updater::{UpdateCheckResult, UpdaterState};

/// 返回当前应用版本号
#[tauri::command]
pub fn get_app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

/// 检查官方 GitHub Releases 正式版更新
#[tauri::command]
pub async fn check_for_update(app: AppHandle) -> AppResult<UpdateCheckResult> {
    #[cfg(desktop)]
    {
        return crate::updater::desktop::check_for_update(&app).await;
    }
    #[cfg(target_os = "android")]
    {
        return crate::updater::android::check_for_update(&app).await;
    }
    #[cfg(not(any(desktop, target_os = "android")))]
    {
        let _ = app;
        Err(AppError::UpdateNotSupported(
            "当前平台暂不支持应用内更新".to_string(),
        ))
    }
}

/// 下载并校验待安装的更新包（进度通过 `nibdown://updater-progress` 事件推送）
#[tauri::command]
pub async fn download_update(app: AppHandle) -> AppResult<()> {
    #[cfg(desktop)]
    {
        return crate::updater::desktop::download_update(&app).await;
    }
    #[cfg(target_os = "android")]
    {
        return crate::updater::android::download_update(&app).await;
    }
    #[cfg(not(any(desktop, target_os = "android")))]
    {
        let _ = app;
        Err(AppError::UpdateNotSupported(
            "当前平台暂不支持应用内更新".to_string(),
        ))
    }
}

/// 取消正在进行中的更新包下载
#[tauri::command]
pub fn cancel_update_download(state: State<'_, UpdaterState>) -> AppResult<()> {
    state.cancel_active_download()
}

/// 桌面端应用已验签更新包并重启应用
#[tauri::command]
pub fn install_and_restart(app: AppHandle) -> AppResult<()> {
    #[cfg(desktop)]
    {
        return crate::updater::desktop::install_and_restart(&app);
    }
    #[cfg(not(desktop))]
    {
        let _ = app;
        Err(AppError::UpdateNotSupported(
            "请使用系统安装器完成移动端更新".to_string(),
        ))
    }
}

/// 检查 Android 是否已允许本应用安装未知来源 APK
#[tauri::command]
pub fn can_install_apk(app: AppHandle) -> AppResult<bool> {
    #[cfg(target_os = "android")]
    {
        return crate::updater::android::can_install_apk(&app);
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Ok(true)
    }
}

/// 打开 Android 系统「安装未知应用」权限设置页
#[tauri::command]
pub fn open_install_permission_settings(app: AppHandle) -> AppResult<()> {
    #[cfg(target_os = "android")]
    {
        return crate::updater::android::open_install_permission_settings(&app);
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Err(AppError::UpdateNotSupported(
            "仅 Android 平台支持安装未知应用权限设置".to_string(),
        ))
    }
}

/// 调起 Android 系统安装器安装已完成 SHA-256 校验的缓存 APK
#[tauri::command]
pub fn install_downloaded_apk(app: AppHandle) -> AppResult<()> {
    #[cfg(target_os = "android")]
    {
        return crate::updater::android::install_downloaded_apk(&app);
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Err(AppError::UpdateNotSupported(
            "仅 Android 平台支持调起 APK 安装器".to_string(),
        ))
    }
}
