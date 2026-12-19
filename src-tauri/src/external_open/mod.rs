#[cfg(any(target_os = "android", test))]
use std::path::Path;

use crate::error::{AppError, AppResult};
#[cfg(any(target_os = "android", test))]
use crate::fs::import_markdown_with_dedupe;
use crate::fs::DocumentPayload;
use crate::state::AppState;

#[cfg(target_os = "android")]
mod android;
#[cfg(target_os = "android")]
pub use android::init_plugin;

/// 外部打开文档允许的最大体积（MB）
pub const EXTERNAL_FILE_MAX_MB: usize = 10;

/// Android 缓存目录下用于暂存外部打开文件的子目录名
#[cfg(any(target_os = "android", test))]
pub const INCOMING_STAGING_DIR_NAME: &str = "incoming";

/// 将 Android 原生插件返回的错误码映射为统一 `AppError`
pub fn map_external_error(code: &str, detail: Option<String>) -> AppError {
    let message = detail.unwrap_or_else(|| "外部文件处理失败".to_string());
    match code {
        "UNSUPPORTED_EXTERNAL_FILE" => AppError::UnsupportedExternalFile(message),
        "EXTERNAL_FILE_TOO_LARGE" => AppError::ExternalFileTooLarge {
            max_mb: EXTERNAL_FILE_MAX_MB,
        },
        _ => AppError::ExternalFileReadFailed(message),
    }
}

/// 校验并消费暂存文件：强制限定在 `<cache_dir>/incoming` 内，读取导入完成后无论成败均删除暂存副本
#[cfg(any(target_os = "android", test))]
pub fn consume_staged_file(
    staged_path: &Path,
    incoming_dir: &Path,
    suggested_name: &str,
    mobile_root: &Path,
) -> AppResult<DocumentPayload> {
    let result = (|| {
        let canonical_incoming = std::fs::canonicalize(incoming_dir).map_err(|err| {
            AppError::ExternalFileReadFailed(format!("无法定位外部文件暂存目录: {err}"))
        })?;
        let canonical_staged = std::fs::canonicalize(staged_path).map_err(|err| {
            AppError::ExternalFileReadFailed(format!("无法定位外部文件暂存副本: {err}"))
        })?;

        if !canonical_staged.starts_with(&canonical_incoming) || !canonical_staged.is_file() {
            return Err(AppError::PathNotAuthorized(
                "外部文件暂存路径超出允许范围".to_string(),
            ));
        }

        let content = std::fs::read_to_string(&canonical_staged).map_err(|err| {
            AppError::UnsupportedExternalFile(format!("外部文件不是有效 UTF-8 文本: {err}"))
        })?;
        let cleaned = content.strip_prefix('\u{feff}').unwrap_or(&content);
        import_markdown_with_dedupe(mobile_root, suggested_name, cleaned)
    })();

    // 无论读取或导入成功与否，均清理该次暂存文件避免敏感缓存滞留
    let _ = std::fs::remove_file(staged_path);
    result
}

/// 消费待处理的外部文件导入请求（桌面端恒为 `None`，Android 端通过原生插件读取暂存文件）
pub fn consume_pending_external_open(
    app: &tauri::AppHandle,
    state: &AppState,
) -> AppResult<Option<DocumentPayload>> {
    #[cfg(target_os = "android")]
    {
        android::consume_pending_external_open(app, state)
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, state);
        Ok(None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn maps_external_error_codes_consistently() {
        assert_eq!(
            map_external_error("UNSUPPORTED_EXTERNAL_FILE", Some("bad ext".to_string())).code(),
            "UNSUPPORTED_EXTERNAL_FILE"
        );
        assert_eq!(
            map_external_error("EXTERNAL_FILE_TOO_LARGE", None).code(),
            "EXTERNAL_FILE_TOO_LARGE"
        );
        assert_eq!(
            map_external_error("EXTERNAL_FILE_READ_FAILED", Some("io".to_string())).code(),
            "EXTERNAL_FILE_READ_FAILED"
        );
        assert_eq!(
            map_external_error("UNKNOWN", None).code(),
            "EXTERNAL_FILE_READ_FAILED"
        );
    }

    #[test]
    fn consumes_staged_file_and_cleans_up_after_import() {
        let cache = TempDir::new().unwrap();
        let incoming = cache.path().join(INCOMING_STAGING_DIR_NAME);
        let mobile_root = TempDir::new().unwrap();
        std::fs::create_dir_all(&incoming).unwrap();

        let staged = incoming.join("sample.md");
        std::fs::write(&staged, "\u{feff}# From WeChat").unwrap();

        let doc =
            consume_staged_file(&staged, &incoming, "weekly.txt", mobile_root.path()).unwrap();
        assert_eq!(doc.name, "weekly.md");
        assert_eq!(doc.content, "# From WeChat");
        assert!(!staged.exists());
    }

    #[test]
    fn rejects_staged_file_outside_incoming_directory() {
        let cache = TempDir::new().unwrap();
        let incoming = cache.path().join(INCOMING_STAGING_DIR_NAME);
        let outside = TempDir::new().unwrap();
        let mobile_root = TempDir::new().unwrap();
        std::fs::create_dir_all(&incoming).unwrap();

        let escaped = outside.path().join("secret.md");
        std::fs::write(&escaped, "secret").unwrap();

        let err = consume_staged_file(&escaped, &incoming, "secret.md", mobile_root.path());
        assert!(matches!(err, Err(AppError::PathNotAuthorized(_))));
        assert!(!mobile_root.path().join("secret.md").exists());
    }
}
