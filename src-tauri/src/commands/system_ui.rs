use tauri::AppHandle;

use crate::error::AppResult;
use crate::system_ui::{self, SafeAreaInsets};

/// 同步移动端系统状态栏与导航栏图标明暗极性
#[tauri::command]
pub fn set_system_bar_theme(app: AppHandle, resolved_theme: String) -> AppResult<()> {
    system_ui::set_system_bar_theme(&app, &resolved_theme)
}

/// 拉取原生层缓存的四向安全区 CSS 像素值（非 Android 端返回 `null`）
#[tauri::command]
pub fn get_safe_area_insets(app: AppHandle) -> AppResult<Option<SafeAreaInsets>> {
    system_ui::get_safe_area_insets(&app)
}
