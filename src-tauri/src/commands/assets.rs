use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::State;
use uuid::Uuid;

use crate::error::{AppError, AppResult};
use crate::fs::{atomic_write_bytes, to_clean_path_string};
use crate::protocol::image_mime_for_path;
use crate::state::AppState;

/// 限制单张本地图片体积不超过 10 MB
const MAX_IMAGE_SIZE_BYTES: usize = 10 * 1024 * 1024;

/// 本地图片保存返回值
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedImageAsset {
    pub relative_path: String,
    pub absolute_path: String,
    pub file_name: String,
}

/// 将前端粘贴/拖入的图片二进制保存至当前文档同级 `assets/` 目录
#[tauri::command]
pub fn save_local_image(
    doc_path: String,
    file_name: String,
    bytes: Vec<u8>,
    state: State<'_, AppState>,
) -> AppResult<SavedImageAsset> {
    if bytes.is_empty() {
        return Err(AppError::UnsupportedImage("图片内容为空".to_string()));
    }
    if bytes.len() > MAX_IMAGE_SIZE_BYTES {
        return Err(AppError::ImageTooLarge { max_mb: 10 });
    }

    let doc_file = PathBuf::from(&doc_path);
    let canonical_doc = state.ensure_path_authorized(&doc_file)?;
    let doc_dir = canonical_doc
        .parent()
        .ok_or_else(|| AppError::InvalidPath(doc_path))?;

    save_image_to_doc_dir(doc_dir, &file_name, &bytes)
}

/// 在指定已授权文档目录下写入防碰撞命名的图片文件
pub fn save_image_to_doc_dir(
    doc_dir: &Path,
    original_name: &str,
    bytes: &[u8],
) -> AppResult<SavedImageAsset> {
    let ext = extract_supported_image_ext(original_name, bytes)?;
    let stem = sanitize_stem(original_name);
    let short_id = &Uuid::new_v4().simple().to_string()[..8];
    let final_name = format!("{stem}-{short_id}.{ext}");

    let assets_dir = doc_dir.join("assets");
    std::fs::create_dir_all(&assets_dir)?;

    let target = assets_dir.join(&final_name);
    atomic_write_bytes(&target, bytes)?;

    Ok(SavedImageAsset {
        relative_path: format!("./assets/{final_name}"),
        absolute_path: to_clean_path_string(&target),
        file_name: final_name,
    })
}

fn extract_supported_image_ext(file_name: &str, bytes: &[u8]) -> AppResult<String> {
    let candidate = Path::new(file_name);
    if image_mime_for_path(candidate).is_some() {
        if let Some(ext) = candidate.extension().and_then(|e| e.to_str()) {
            return Ok(ext.to_ascii_lowercase());
        }
    }
    // 对剪贴板粘贴无后缀图片基于常见文件头做兜底识别
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Ok("png".to_string());
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Ok("jpg".to_string());
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return Ok("gif".to_string());
    }
    if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Ok("webp".to_string());
    }
    Err(AppError::UnsupportedImage(file_name.to_string()))
}

fn sanitize_stem(file_name: &str) -> String {
    let raw_stem = Path::new(file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("image");
    let cleaned: String = raw_stem
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('-');
    if trimmed.is_empty() {
        "image".to_string()
    } else {
        trimmed.chars().take(32).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn saves_unique_image_under_assets_directory() {
        let dir = TempDir::new().unwrap();
        let png_bytes = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

        let first = save_image_to_doc_dir(dir.path(), "my screen shot.png", &png_bytes).unwrap();
        let second = save_image_to_doc_dir(dir.path(), "my screen shot.png", &png_bytes).unwrap();

        assert!(first.relative_path.starts_with("./assets/my-screen-shot-"));
        assert!(first.relative_path.ends_with(".png"));
        assert_ne!(first.file_name, second.file_name);
        assert!(Path::new(&first.absolute_path).is_file());
    }

    #[test]
    fn rejects_unsupported_image_bytes() {
        let dir = TempDir::new().unwrap();
        let err = save_image_to_doc_dir(dir.path(), "script.exe", b"MZ12345");
        assert!(matches!(err, Err(AppError::UnsupportedImage(_))));
    }
}
