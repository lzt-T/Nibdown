use std::path::{Component, Path, PathBuf};

use percent_encoding::percent_decode_str;
use tauri::http::{Request, Response, StatusCode};

use crate::error::{AppError, AppResult};
use crate::state::AppState;

/// 根据图片扩展名映射到安全 MIME 类型（仅允许受支持的图片格式）
pub fn image_mime_for_path(path: &Path) -> Option<&'static str> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    match ext.as_str() {
        "png" => Some("image/png"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        "svg" => Some("image/svg+xml"),
        "avif" => Some("image/avif"),
        "bmp" => Some("image/bmp"),
        _ => None,
    }
}

/// 校验并解析自定义协议请求中的目标文件路径（阻断 `..` 遍历、越权访问与非图片资源）
pub fn resolve_authorized_image(raw_uri_path: &str, state: &AppState) -> AppResult<(Vec<u8>, &'static str)> {
    let decoded = percent_decode_str(raw_uri_path)
        .decode_utf8()
        .map_err(|_| AppError::InvalidPath("URI 包含无效 UTF-8 编码".to_string()))?;

    let normalized_path = normalize_uri_fs_path(&decoded);
    let candidate = PathBuf::from(&normalized_path);

    // 显式阻断任何含有 `..` 的路径段
    if candidate
        .components()
        .any(|c| matches!(c, Component::ParentDir))
    {
        return Err(AppError::PathNotAuthorized("禁止路径遍历".to_string()));
    }

    let mime = image_mime_for_path(&candidate)
        .ok_or_else(|| AppError::UnsupportedImage(normalized_path.clone()))?;

    let canonical = state.ensure_path_authorized(&candidate)?;
    if !canonical.is_file() {
        return Err(AppError::NotFound(normalized_path));
    }
    let bytes = std::fs::read(&canonical)?;
    Ok((bytes, mime))
}

/// 处理 `nibdown-file:` 自定义 URI 协议请求并生成 HTTP 响应
pub fn handle_nibdown_file_request(
    request: &Request<Vec<u8>>,
    state: &AppState,
) -> Response<Vec<u8>> {
    let raw_path = request.uri().path();
    match resolve_authorized_image(raw_path, state) {
        Ok((bytes, mime)) => Response::builder()
            .status(StatusCode::OK)
            .header("Content-Type", mime)
            .header("Cache-Control", "no-cache")
            .body(bytes)
            .unwrap_or_else(|_| empty_error_response(StatusCode::INTERNAL_SERVER_ERROR)),
        Err(AppError::NotFound(_)) => empty_error_response(StatusCode::NOT_FOUND),
        Err(AppError::PathNotAuthorized(_)) | Err(AppError::UnsupportedImage(_)) => {
            empty_error_response(StatusCode::FORBIDDEN)
        }
        Err(_) => empty_error_response(StatusCode::BAD_REQUEST),
    }
}

fn empty_error_response(status: StatusCode) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .header("Content-Type", "text/plain; charset=utf-8")
        .body(Vec::new())
        .expect("valid error response")
}

/// 将 URI Path（如 Windows 下的 `/D:/notes/assets/a.png` 或 POSIX `/home/...`、`//home/...`）转换为本地路径字符串
fn normalize_uri_fs_path(uri_path: &str) -> String {
    let bytes = uri_path.as_bytes();
    if bytes.len() >= 4
        && bytes[0] == b'/'
        && bytes[1].is_ascii_alphabetic()
        && bytes[2] == b':'
        && (bytes[3] == b'/' || bytes[3] == b'\\')
    {
        uri_path[1..].to_string()
    } else if uri_path.starts_with("//") {
        // Linux/macOS 下 convertFileSrc 将 `/home/...` 编码为 `/%2Fhome%2F...`，解码后折叠多余前导斜杠
        format!("/{}", uri_path.trim_start_matches('/'))
    } else {
        uri_path.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn serves_authorized_image_and_blocks_traversal_and_non_images() {
        let workspace = TempDir::new().unwrap();
        let outside = TempDir::new().unwrap();

        let assets = workspace.path().join("assets");
        std::fs::create_dir_all(&assets).unwrap();
        let valid_img = assets.join("pic.png");
        std::fs::write(&valid_img, [0x89, 0x50, 0x4E, 0x47]).unwrap();

        let secret_txt = workspace.path().join("secret.txt");
        std::fs::write(&secret_txt, "not an image").unwrap();

        let outside_img = outside.path().join("leak.png");
        std::fs::write(&outside_img, [1, 2, 3]).unwrap();

        let state = AppState::new();
        state.set_workspace_root(Some(workspace.path())).unwrap();

        let valid_uri_path = format!("/{}", valid_img.to_string_lossy().replace('\\', "/"));
        let (bytes, mime) = resolve_authorized_image(&valid_uri_path, &state).unwrap();
        assert_eq!(mime, "image/png");
        assert_eq!(bytes, vec![0x89, 0x50, 0x4E, 0x47]);

        // 路径遍历拦截
        let traversal = format!(
            "/{}/../{}",
            assets.to_string_lossy().replace('\\', "/"),
            outside_img.file_name().unwrap().to_string_lossy()
        );
        assert!(matches!(
            resolve_authorized_image(&traversal, &state),
            Err(AppError::PathNotAuthorized(_))
        ));

        // 越权目录拦截
        let outside_uri_path = format!("/{}", outside_img.to_string_lossy().replace('\\', "/"));
        assert!(matches!(
            resolve_authorized_image(&outside_uri_path, &state),
            Err(AppError::PathNotAuthorized(_))
        ));

        // 非图片文件拒绝
        let txt_uri_path = format!("/{}", secret_txt.to_string_lossy().replace('\\', "/"));
        assert!(matches!(
            resolve_authorized_image(&txt_uri_path, &state),
            Err(AppError::UnsupportedImage(_))
        ));
    }

    #[test]
    fn normalizes_windows_and_posix_uri_paths() {
        assert_eq!(
            normalize_uri_fs_path("/D:/notes/assets/a.png"),
            "D:/notes/assets/a.png"
        );
        assert_eq!(
            normalize_uri_fs_path("/home/alice/notes/assets/a.png"),
            "/home/alice/notes/assets/a.png"
        );
        assert_eq!(
            normalize_uri_fs_path("//home/alice/notes/assets/a.png"),
            "/home/alice/notes/assets/a.png"
        );
        assert_eq!(
            normalize_uri_fs_path("///var/tmp/pic.png"),
            "/var/tmp/pic.png"
        );
    }

    #[test]
    fn serves_percent_encoded_uri_path() {
        let workspace = TempDir::new().unwrap();
        let assets = workspace.path().join("assets");
        std::fs::create_dir_all(&assets).unwrap();
        let valid_img = assets.join("encoded.png");
        std::fs::write(&valid_img, [0x89, 0x50, 0x4E, 0x47]).unwrap();

        let state = AppState::new();
        state.set_workspace_root(Some(workspace.path())).unwrap();

        // 模拟 Tauri convertFileSrc 对绝对路径中的 `/` 执行百分号编码（如 `/%2Fhome%2F...`）
        let normalized_img = valid_img.to_string_lossy().replace('\\', "/");
        let encoded_uri_path = format!("/{}", normalized_img.replace('/', "%2F"));
        let (bytes, mime) = resolve_authorized_image(&encoded_uri_path, &state).unwrap();
        assert_eq!(mime, "image/png");
        assert_eq!(bytes, vec![0x89, 0x50, 0x4E, 0x47]);

        // 百分号编码的 `..` 遍历仍须被拦截
        let encoded_traversal = format!(
            "/{}%2F..%2Fsecret.png",
            assets.to_string_lossy().replace('\\', "/").replace('/', "%2F")
        );
        assert!(matches!(
            resolve_authorized_image(&encoded_traversal, &state),
            Err(AppError::PathNotAuthorized(_))
        ));
    }
}
