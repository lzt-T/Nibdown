use std::path::PathBuf;

use tauri::State;

use crate::error::{AppError, AppResult};
use crate::fs::{
    atomic_write_text, ensure_markdown_filename, read_markdown_document, to_clean_path_string,
    DocumentPayload,
};
use crate::state::AppState;

/// 读取指定 Markdown 文档并同步更新活动文档目录授权
#[tauri::command]
pub fn read_document(
    path: String,
    state: State<'_, AppState>,
) -> AppResult<DocumentPayload> {
    let target = PathBuf::from(&path);
    if !target.is_file() {
        return Err(AppError::NotFound(path));
    }
    // 单文件打开场景下，将文件所在父目录纳入活动文档目录授权以允许相对图片读取与保存
    if let Some(parent) = target.parent() {
        state.set_active_document_dir(Some(parent))?;
    }
    let canonical = state.ensure_path_authorized(&target)?;
    read_markdown_document(&canonical)
}

/// 原子保存 Markdown 文档内容到授权路径
#[tauri::command]
pub fn save_document(
    path: String,
    content: String,
    state: State<'_, AppState>,
) -> AppResult<String> {
    let target = PathBuf::from(&path);
    let canonical_target = if target.exists() {
        state.ensure_path_authorized(&target)?
    } else {
        // 允许在用户刚通过系统 Save 对话框选定的目录中创建新文件
        if let Some(parent) = target.parent() {
            if parent.is_dir() && state.workspace_root()?.is_none() {
                state.set_active_document_dir(Some(parent))?;
            }
        }
        state.ensure_new_target_authorized(&target)?
    };
    atomic_write_text(&canonical_target, &content)?;
    Ok(to_clean_path_string(&canonical_target))
}

/// 通过用户选定的绝对路径保存“新建未命名缓冲”或另存为新文件
#[tauri::command]
pub fn save_document_as(
    path: String,
    content: String,
    state: State<'_, AppState>,
) -> AppResult<DocumentPayload> {
    let target = PathBuf::from(&path);
    let parent = target
        .parent()
        .ok_or_else(|| AppError::InvalidPath(path.clone()))?;
    if !parent.is_dir() {
        std::fs::create_dir_all(parent)?;
    }
    state.set_active_document_dir(Some(parent))?;
    let authorized = state.ensure_new_target_authorized(&target)?;
    atomic_write_text(&authorized, &content)?;
    read_markdown_document(&authorized)
}

/// 将外部导入的 Markdown 内容保存到移动端本地文档空间（避开同名冲突）
#[tauri::command]
pub fn import_markdown_to_mobile_root(
    suggested_name: String,
    content: String,
    state: State<'_, AppState>,
) -> AppResult<DocumentPayload> {
    let root = state
        .mobile_docs_root()?
        .ok_or_else(|| AppError::Internal("移动端文档空间尚未初始化".to_string()))?;
    let base_name = ensure_markdown_filename(&suggested_name)?;
    let mut candidate = root.join(&base_name);
    if candidate.exists() {
        let stem = candidate
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("note")
            .to_string();
        let ext = candidate
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("md")
            .to_string();
        let mut index = 1usize;
        loop {
            let next = root.join(format!("{stem}-{index}.{ext}"));
            if !next.exists() {
                candidate = next;
                break;
            }
            index += 1;
        }
    }
    atomic_write_text(&candidate, &content)?;
    read_markdown_document(&candidate)
}
