use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::{AppHandle, Manager, State};

use crate::error::{AppError, AppResult};
use crate::fs::{
    create_markdown_file, create_subdirectory, delete_workspace_entry, rename_workspace_entry,
    scan_workspace_tree, to_clean_path_string, WorkspaceNode,
};
use crate::state::AppState;

/// 运行环境信息（供前端识别桌面端/移动端平台差异）
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppEnvironment {
    pub platform: &'static str,
    pub is_mobile: bool,
}

/// 移动端文档空间初始化返回值
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MobileWorkspaceInit {
    pub root_path: String,
    pub tree: Vec<WorkspaceNode>,
    pub default_doc_path: Option<String>,
}

/// 返回当前运行平台类型
#[tauri::command]
pub fn get_app_environment() -> AppEnvironment {
    let is_mobile = cfg!(any(target_os = "android", target_os = "ios"));
    let platform = if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "android") {
        "android"
    } else if cfg!(target_os = "ios") {
        "ios"
    } else {
        "linux"
    };
    AppEnvironment {
        platform,
        is_mobile,
    }
}

/// 初始化移动端应用沙盒文档目录并写入欢迎文档（仅首开空目录时生成）
#[tauri::command]
pub fn init_mobile_workspace(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<MobileWorkspaceInit> {
    let base_dir = resolve_mobile_notes_base(&app)?;
    std::fs::create_dir_all(&base_dir)?;

    let canonical_root = state.set_mobile_docs_root(&base_dir)?;
    state.set_workspace_root(Some(&canonical_root))?;

    let mut tree = scan_workspace_tree(&canonical_root)?;
    let mut default_doc_path = None;
    if tree.is_empty() {
        let welcome = canonical_root.join("Welcome.md");
        if !welcome.exists() {
            crate::fs::atomic_write_text(
                &welcome,
                "# Nibdown\n\n欢迎使用 Nibdown，开始记录你的第一篇 Markdown 笔记。\n",
            )?;
        }
        tree = scan_workspace_tree(&canonical_root)?;
        default_doc_path = Some(to_clean_path_string(&welcome));
    }

    Ok(MobileWorkspaceInit {
        root_path: to_clean_path_string(&canonical_root),
        tree,
        default_doc_path,
    })
}

/// 打开并授权本地文件夹工作区，返回过滤后的目录树
#[tauri::command]
pub fn open_workspace(
    root_path: String,
    state: State<'_, AppState>,
) -> AppResult<Vec<WorkspaceNode>> {
    let path = PathBuf::from(&root_path);
    let canonical = state
        .set_workspace_root(Some(&path))?
        .ok_or_else(|| AppError::InvalidPath(root_path))?;
    scan_workspace_tree(&canonical)
}

/// 刷新指定工作区目录树（校验必须在当前已授权工作区内）
#[tauri::command]
pub fn list_workspace_tree(
    root_path: String,
    state: State<'_, AppState>,
) -> AppResult<Vec<WorkspaceNode>> {
    let canonical = state.ensure_path_authorized(&PathBuf::from(root_path))?;
    scan_workspace_tree(&canonical)
}

/// 在授权工作区目录内创建新笔记文件
#[tauri::command]
pub fn create_file(
    parent_dir: String,
    name: String,
    state: State<'_, AppState>,
) -> AppResult<String> {
    let canonical_parent = state.ensure_path_authorized(&PathBuf::from(parent_dir))?;
    let created = create_markdown_file(&canonical_parent, &name)?;
    Ok(to_clean_path_string(&created))
}

/// 在授权工作区目录内创建新子文件夹
#[tauri::command]
pub fn create_folder(
    parent_dir: String,
    name: String,
    state: State<'_, AppState>,
) -> AppResult<String> {
    let canonical_parent = state.ensure_path_authorized(&PathBuf::from(parent_dir))?;
    let created = create_subdirectory(&canonical_parent, &name)?;
    Ok(to_clean_path_string(&created))
}

/// 在授权范围内重命名文件或目录
#[tauri::command]
pub fn rename_entry(
    target_path: String,
    new_name: String,
    state: State<'_, AppState>,
) -> AppResult<String> {
    let canonical_target = state.ensure_path_authorized(&PathBuf::from(target_path))?;
    // 禁止将工作区根目录自身重命名
    if state
        .workspace_root()?
        .is_some_and(|root| root == canonical_target)
    {
        return Err(AppError::PathNotAuthorized(
            "不能直接重命名当前工作区根目录".to_string(),
        ));
    }
    let renamed = rename_workspace_entry(&canonical_target, &new_name)?;
    Ok(to_clean_path_string(&renamed))
}

/// 删除授权范围内的文件或目录
#[tauri::command]
pub fn delete_entry(target_path: String, state: State<'_, AppState>) -> AppResult<()> {
    let canonical_target = state.ensure_path_authorized(&PathBuf::from(target_path))?;
    if state
        .workspace_root()?
        .is_some_and(|root| root == canonical_target)
    {
        return Err(AppError::PathNotAuthorized(
            "不能直接删除当前工作区根目录".to_string(),
        ));
    }
    delete_workspace_entry(&canonical_target)
}

/// 判断给定路径列表在磁盘上哪些仍然存在（用于过滤无效历史记录）
#[tauri::command]
pub fn filter_existing_paths(paths: Vec<String>) -> Vec<String> {
    paths
        .into_iter()
        .filter(|p| PathBuf::from(p).exists())
        .collect()
}

/// 取出待打开的外部启动文档路径（冷启动命令行参数或系统打开文件事件）
#[tauri::command]
pub fn take_pending_open_file(state: State<'_, AppState>) -> AppResult<Option<String>> {
    let pending = state.take_pending_open_file()?;
    Ok(pending.map(|p| to_clean_path_string(&p)))
}

/// 从命令行参数列表（调用方应跳过 `argv[0]`）中提取第一个存在的 Markdown 文档路径
pub fn extract_markdown_path_from_args<I, S>(args: I, cwd: Option<&Path>) -> Option<PathBuf>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    for raw in args {
        let trimmed = raw.as_ref().trim().trim_matches('"');
        if trimmed.is_empty() || trimmed.starts_with('-') {
            continue;
        }
        let path = PathBuf::from(trimmed);
        let candidate = if path.is_absolute() {
            path
        } else if let Some(base) = cwd {
            base.join(path)
        } else {
            path
        };
        if !candidate.is_file() {
            continue;
        }
        let is_markdown = candidate
            .extension()
            .and_then(|ext| ext.to_str())
            .is_some_and(|ext| {
                ext.eq_ignore_ascii_case("md") || ext.eq_ignore_ascii_case("markdown")
            });
        if !is_markdown {
            continue;
        }
        if let Ok(canonical) = std::fs::canonicalize(&candidate) {
            return Some(canonical);
        }
    }
    None
}

fn resolve_mobile_notes_base(app: &AppHandle) -> AppResult<PathBuf> {
    #[cfg(target_os = "ios")]
    let base = app
        .path()
        .document_dir()
        .map_err(|e| AppError::Internal(e.to_string()))?;
    #[cfg(not(target_os = "ios"))]
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| AppError::Internal(e.to_string()))?;

    Ok(base.join("notes"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn extracts_markdown_path_from_args_skipping_flags_and_non_markdown() {
        let dir = TempDir::new().unwrap();
        let txt_file = dir.path().join("notes.txt");
        let md_file = dir.path().join("hello.md");
        let upper_file = dir.path().join("README.MARKDOWN");
        std::fs::write(&txt_file, "plain").unwrap();
        std::fs::write(&md_file, "# hello").unwrap();
        std::fs::write(&upper_file, "# readme").unwrap();

        let missing = dir.path().join("missing.md");
        let picked = extract_markdown_path_from_args(
            [
                "--debug".to_string(),
                "-psn_0_12345".to_string(),
                txt_file.display().to_string(),
                missing.display().to_string(),
                format!("\"{}\"", md_file.display()),
            ],
            None,
        );
        assert_eq!(picked, Some(std::fs::canonicalize(&md_file).unwrap()));

        let relative_picked =
            extract_markdown_path_from_args(["README.MARKDOWN"], Some(dir.path()));
        assert_eq!(
            relative_picked,
            Some(std::fs::canonicalize(&upper_file).unwrap())
        );

        let none_picked = extract_markdown_path_from_args(
            ["--flag", txt_file.to_str().unwrap()],
            Some(dir.path()),
        );
        assert!(none_picked.is_none());
    }
}
