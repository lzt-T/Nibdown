use serde::Serialize;
use tauri::plugin::{Builder, PluginHandle, TauriPlugin};
use tauri::{AppHandle, Manager, Runtime};

use crate::error::{AppError, AppResult};
use crate::system_ui::SafeAreaInsets;

/// Android 系统 UI 插件桥接句柄
pub struct AndroidSystemUiBridge<R: Runtime>(PluginHandle<R>);

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SetSystemBarAppearancePayload {
    is_light: bool,
}

/// 初始化轻量 Android 系统 UI 插件，注册 `io.github.nibdown.app.SystemUiPlugin`
pub fn init_plugin<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("nibdown-android-system-ui")
        .setup(|app, api| {
            let handle =
                api.register_android_plugin("io.github.nibdown.app", "SystemUiPlugin")?;
            app.manage(AndroidSystemUiBridge(handle));
            Ok(())
        })
        .build()
}

/// 调用 Android 原生插件设置状态栏与导航栏图标明暗极性
pub fn set_system_bar_appearance(app: &AppHandle, is_light: bool) -> AppResult<()> {
    let bridge = app.state::<AndroidSystemUiBridge<tauri::Wry>>();
    bridge
        .0
        .run_mobile_plugin::<()>(
            "setSystemBarAppearance",
            SetSystemBarAppearancePayload { is_light },
        )
        .map_err(|err| AppError::Internal(format!("设置系统栏图标明暗失败: {err}")))
}

/// 调用 Android 原生插件拉取最新安全区 CSS 像素值
pub fn get_safe_area_insets(app: &AppHandle) -> AppResult<Option<SafeAreaInsets>> {
    let bridge = app.state::<AndroidSystemUiBridge<tauri::Wry>>();
    let insets: SafeAreaInsets = bridge
        .0
        .run_mobile_plugin("getSafeAreaInsets", ())
        .map_err(|err| AppError::Internal(format!("获取原生安全区失败: {err}")))?;
    Ok(Some(insets))
}
