use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

#[cfg(target_os = "android")]
mod android;
#[cfg(target_os = "android")]
pub use android::init_plugin;

/// Android 原生换算后的四向安全区 CSS 像素值
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SafeAreaInsets {
    pub top: u32,
    pub right: u32,
    pub bottom: u32,
    pub left: u32,
}

/// 解析已解析主题字符串是否为浅色模式（对应深色系统栏图标）
pub fn parse_is_light_theme(resolved_theme: &str) -> AppResult<bool> {
    match resolved_theme {
        "light" => Ok(true),
        "dark" => Ok(false),
        other => Err(AppError::Internal(format!("不支持的主题值: {other}"))),
    }
}

/// 同步系统状态栏与导航栏图标明暗（仅 Android 端生效，其他平台静默返回）
pub fn set_system_bar_theme(app: &tauri::AppHandle, resolved_theme: &str) -> AppResult<()> {
    let is_light = parse_is_light_theme(resolved_theme)?;
    #[cfg(target_os = "android")]
    {
        android::set_system_bar_appearance(app, is_light)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, is_light);
        Ok(())
    }
}

/// 获取原生安全区 CSS 像素值（仅 Android 端返回实测值，其他平台返回 `None` 以回退 CSS `env()`）
pub fn get_safe_area_insets(app: &tauri::AppHandle) -> AppResult<Option<SafeAreaInsets>> {
    #[cfg(target_os = "android")]
    {
        android::get_safe_area_insets(app)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Ok(None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_valid_resolved_themes() {
        assert_eq!(parse_is_light_theme("light").unwrap(), true);
        assert_eq!(parse_is_light_theme("dark").unwrap(), false);
        assert!(parse_is_light_theme("system").is_err());
        assert!(parse_is_light_theme("").is_err());
    }

    #[test]
    fn serializes_safe_area_insets_in_camel_case() {
        let insets = SafeAreaInsets {
            top: 32,
            right: 0,
            bottom: 48,
            left: 16,
        };
        let json = serde_json::to_value(insets).unwrap();
        assert_eq!(
            json,
            serde_json::json!({ "top": 32, "right": 0, "bottom": 48, "left": 16 })
        );
        let decoded: SafeAreaInsets = serde_json::from_value(json).unwrap();
        assert_eq!(decoded, insets);
    }
}
