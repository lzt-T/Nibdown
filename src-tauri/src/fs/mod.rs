use std::cmp::Ordering;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

use serde::Serialize;
use tempfile::NamedTempFile;

use crate::error::{AppError, AppResult};

/// 工作区树节点类型（与前端 `WorkspaceNode` 对应）
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceNode {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Vec<WorkspaceNode>,
}

/// 文档读取载荷（与前端 `DocumentPayload` 对应）
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentPayload {
    pub path: String,
    pub name: String,
    pub parent_dir: String,
    pub content: String,
    pub read_only: bool,
}

/// 去除 Windows `\\?\` 规范化前缀，便于前端路径展示与跨端 URI 拼接
pub fn to_clean_path_string(path: &Path) -> String {
    let raw = path.to_string_lossy();
    if let Some(unc) = raw.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{unc}")
    } else if let Some(stripped) = raw.strip_prefix(r"\\?\") {
        stripped.to_string()
    } else {
        raw.into_owned()
    }
}

/// 校验单个文件或文件夹名称是否合法（禁止路径分隔符、相对跳转与系统保留字符）
pub fn validate_entry_name(name: &str) -> AppResult<String> {
    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        return Err(AppError::InvalidPath("名称不能为空或相对路径标识".to_string()));
    }
    let forbidden = ['/', '\\', '\0', '<', '>', ':', '"', '|', '?', '*'];
    if trimmed.chars().any(|c| forbidden.contains(&c) || c.is_control()) {
        return Err(AppError::InvalidPath(format!(
            "名称包含非法字符: {trimmed}"
        )));
    }
    Ok(trimmed.to_string())
}

/// 确保笔记文件名以 `.md` 或 `.markdown` 结尾
pub fn ensure_markdown_filename(name: &str) -> AppResult<String> {
    let valid = validate_entry_name(name)?;
    let lower = valid.to_ascii_lowercase();
    if lower.ends_with(".md") || lower.ends_with(".markdown") {
        Ok(valid)
    } else {
        Ok(format!("{valid}.md"))
    }
}

/// 规范化外部导入的 Markdown 文件名：清理非法字符并将 `.txt`/无后缀统一归一化为 `.md`
pub fn normalize_imported_markdown_filename(raw_name: &str) -> String {
    let segment = raw_name
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(raw_name)
        .trim();

    let forbidden = ['/', '\\', '\0', '<', '>', ':', '"', '|', '?', '*'];
    let sanitized: String = segment
        .chars()
        .map(|c| {
            if forbidden.contains(&c) || c.is_control() {
                '_'
            } else {
                c
            }
        })
        .collect();

    let cleaned = sanitized.trim().trim_matches('.');
    if cleaned.is_empty() || cleaned == "." || cleaned == ".." {
        return "imported.md".to_string();
    }

    let path = Path::new(cleaned);
    let ext = path
        .extension()
        .and_then(|value| value.to_str())
        .map(|value| value.to_ascii_lowercase());
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .trim()
        .trim_matches('.');

    match ext.as_deref() {
        Some("md") | Some("markdown") if !stem.is_empty() => cleaned.to_string(),
        Some("txt") if !stem.is_empty() => format!("{stem}.md"),
        _ => format!("{cleaned}.md"),
    }
}

/// 将外部 Markdown 内容导入指定根目录：同名且内容完全一致时复用已有文件，异内容则递增命名防覆盖
pub fn import_markdown_with_dedupe(
    root: &Path,
    suggested_name: &str,
    content: &str,
) -> AppResult<DocumentPayload> {
    if !root.is_dir() {
        return Err(AppError::NotFound(to_clean_path_string(root)));
    }

    let base_name = normalize_imported_markdown_filename(suggested_name);
    let base_path = Path::new(&base_name);
    let stem = base_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("imported")
        .to_string();
    let ext = base_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("md")
        .to_string();

    let mut index = 0usize;
    loop {
        let candidate = if index == 0 {
            root.join(&base_name)
        } else {
            root.join(format!("{stem}-{index}.{ext}"))
        };

        if !candidate.exists() {
            atomic_write_text(&candidate, content)?;
            return read_markdown_document(&candidate);
        }

        if candidate.is_file() {
            if let Ok(existing_content) = fs::read_to_string(&candidate) {
                if existing_content == content {
                    return read_markdown_document(&candidate);
                }
            }
        }

        index += 1;
    }
}

/// 递归扫描工作区目录树：跳过 `.git`、`node_modules` 及隐藏目录，仅保留 `.md`/`.markdown` 与非空目录
pub fn scan_workspace_tree(root: &Path) -> AppResult<Vec<WorkspaceNode>> {
    if !root.is_dir() {
        return Err(AppError::InvalidPath(format!(
            "工作区路径不是目录: {}",
            root.display()
        )));
    }
    scan_dir_children(root)
}

fn scan_dir_children(dir: &Path) -> AppResult<Vec<WorkspaceNode>> {
    let mut nodes = Vec::new();
    let entries = fs::read_dir(dir)?;

    for entry_res in entries {
        let entry = match entry_res {
            Ok(item) => item,
            Err(_) => continue,
        };
        let file_name = entry.file_name().to_string_lossy().into_owned();
        if should_skip_entry(&file_name) {
            continue;
        }
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        // 跳过符号链接目录，防止递归环路与越权扫描
        if file_type.is_symlink() {
            continue;
        }

        let path = entry.path();
        if file_type.is_dir() {
            let children = scan_dir_children(&path)?;
            if !children.is_empty() {
                nodes.push(WorkspaceNode {
                    name: file_name,
                    path: to_clean_path_string(&path),
                    is_dir: true,
                    children,
                });
            }
        } else if file_type.is_file() && is_markdown_file(&file_name) {
            nodes.push(WorkspaceNode {
                name: file_name,
                path: to_clean_path_string(&path),
                is_dir: false,
                children: Vec::new(),
            });
        }
    }

    nodes.sort_by(compare_workspace_nodes);
    Ok(nodes)
}

fn should_skip_entry(name: &str) -> bool {
    name.starts_with('.') || name.eq_ignore_ascii_case("node_modules")
}

fn is_markdown_file(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.ends_with(".md") || lower.ends_with(".markdown")
}

fn compare_workspace_nodes(a: &WorkspaceNode, b: &WorkspaceNode) -> Ordering {
    match (a.is_dir, b.is_dir) {
        (true, false) => Ordering::Less,
        (false, true) => Ordering::Greater,
        _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
    }
}

/// 检测文件是否为只读状态（结合元数据只读位与实际写句柄探测）
pub fn is_file_read_only(path: &Path) -> AppResult<bool> {
    let meta = fs::metadata(path)?;
    if meta.permissions().readonly() {
        return Ok(true);
    }
    match OpenOptions::new().write(true).open(path) {
        Ok(_) => Ok(false),
        Err(err) if err.kind() == std::io::ErrorKind::PermissionDenied => Ok(true),
        Err(err) => Err(AppError::Io(err)),
    }
}

/// 读取 Markdown 文档文本与权限状态
pub fn read_markdown_document(path: &Path) -> AppResult<DocumentPayload> {
    if !path.is_file() {
        return Err(AppError::NotFound(to_clean_path_string(path)));
    }
    let content = fs::read_to_string(path)?;
    let read_only = is_file_read_only(path)?;
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| "Untitled.md".to_string());
    let parent_dir = path
        .parent()
        .map(to_clean_path_string)
        .unwrap_or_default();

    Ok(DocumentPayload {
        path: to_clean_path_string(path),
        name,
        parent_dir,
        content,
        read_only,
    })
}

/// 原子写入文本文件（通过同目录临时文件落盘并替换目标文件）
pub fn atomic_write_text(path: &Path, content: &str) -> AppResult<()> {
    if path.exists() {
        if path.is_dir() {
            return Err(AppError::InvalidPath(to_clean_path_string(path)));
        }
        if is_file_read_only(path)? {
            return Err(AppError::ReadOnly(to_clean_path_string(path)));
        }
    }
    atomic_write_bytes(path, content.as_bytes())
}

/// 原子写入任意二进制内容到目标文件
pub fn atomic_write_bytes(path: &Path, bytes: &[u8]) -> AppResult<()> {
    let parent = path
        .parent()
        .ok_or_else(|| AppError::InvalidPath(to_clean_path_string(path)))?;
    fs::create_dir_all(parent)?;

    let mut temp = NamedTempFile::new_in(parent)?;
    temp.write_all(bytes)?;
    temp.as_file().sync_all()?;
    temp.persist(path).map_err(|err| AppError::Io(err.error))?;
    Ok(())
}

/// 在指定授权父目录下新建空或带初始内容的 Markdown 文件
pub fn create_markdown_file(parent_dir: &Path, raw_name: &str) -> AppResult<PathBuf> {
    if !parent_dir.is_dir() {
        return Err(AppError::NotFound(to_clean_path_string(parent_dir)));
    }
    let file_name = ensure_markdown_filename(raw_name)?;
    let target = parent_dir.join(&file_name);
    if target.exists() {
        return Err(AppError::AlreadyExists(to_clean_path_string(&target)));
    }
    let stem = Path::new(&file_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Untitled");
    atomic_write_text(&target, &format!("# {stem}\n\n"))?;
    Ok(target)
}

/// 在指定授权父目录下新建子目录
pub fn create_subdirectory(parent_dir: &Path, raw_name: &str) -> AppResult<PathBuf> {
    if !parent_dir.is_dir() {
        return Err(AppError::NotFound(to_clean_path_string(parent_dir)));
    }
    let dir_name = validate_entry_name(raw_name)?;
    let target = parent_dir.join(dir_name);
    if target.exists() {
        return Err(AppError::AlreadyExists(to_clean_path_string(&target)));
    }
    fs::create_dir(&target)?;
    Ok(target)
}

/// 同级重命名文件或目录，禁止名称冲突与非法路径
pub fn rename_workspace_entry(source: &Path, new_raw_name: &str) -> AppResult<PathBuf> {
    if !source.exists() {
        return Err(AppError::NotFound(to_clean_path_string(source)));
    }
    let parent = source
        .parent()
        .ok_or_else(|| AppError::InvalidPath(to_clean_path_string(source)))?;
    let next_name = if source.is_file() {
        ensure_markdown_filename(new_raw_name)?
    } else {
        validate_entry_name(new_raw_name)?
    };
    let target = parent.join(next_name);
    if target == source {
        return Ok(target);
    }
    if target.exists() {
        return Err(AppError::AlreadyExists(to_clean_path_string(&target)));
    }
    fs::rename(source, &target)?;
    Ok(target)
}

/// 删除文件或目录
pub fn delete_workspace_entry(target: &Path) -> AppResult<()> {
    if !target.exists() {
        return Err(AppError::NotFound(to_clean_path_string(target)));
    }
    if target.is_dir() {
        fs::remove_dir_all(target)?;
    } else {
        fs::remove_file(target)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn scans_only_markdown_and_non_empty_dirs_skipping_ignored() {
        let temp = TempDir::new().unwrap();
        let root = temp.path();

        fs::create_dir_all(root.join(".git")).unwrap();
        fs::write(root.join(".git/HEAD.md"), "ignored").unwrap();
        fs::create_dir_all(root.join("node_modules/pkg")).unwrap();
        fs::write(root.join("node_modules/pkg/readme.md"), "ignored").unwrap();
        fs::create_dir_all(root.join("empty_dir")).unwrap();
        fs::create_dir_all(root.join("assets")).unwrap();
        fs::write(root.join("assets/photo.png"), [1, 2, 3]).unwrap();

        fs::create_dir_all(root.join("guides")).unwrap();
        fs::write(root.join("guides/intro.markdown"), "# Intro").unwrap();
        fs::write(root.join("notes.md"), "# Notes").unwrap();
        fs::write(root.join("plain.txt"), "skip me").unwrap();

        let tree = scan_workspace_tree(root).unwrap();
        assert_eq!(tree.len(), 2);
        assert_eq!(tree[0].name, "guides");
        assert!(tree[0].is_dir);
        assert_eq!(tree[0].children.len(), 1);
        assert_eq!(tree[0].children[0].name, "intro.markdown");
        assert_eq!(tree[1].name, "notes.md");
        assert!(!tree[1].is_dir);
    }

    #[test]
    fn rejects_invalid_names_and_collisions() {
        let temp = TempDir::new().unwrap();
        assert!(validate_entry_name("").is_err());
        assert!(validate_entry_name("..").is_err());
        assert!(validate_entry_name("a/b").is_err());
        assert!(validate_entry_name("bad*name").is_err());

        let created = create_markdown_file(temp.path(), "hello").unwrap();
        assert!(created.ends_with("hello.md"));
        assert!(matches!(
            create_markdown_file(temp.path(), "hello.md"),
            Err(AppError::AlreadyExists(_))
        ));
    }

    #[test]
    fn atomic_write_respects_read_only_and_preserves_content() {
        let temp = TempDir::new().unwrap();
        let file = temp.path().join("doc.md");
        atomic_write_text(&file, "initial").unwrap();
        assert_eq!(fs::read_to_string(&file).unwrap(), "initial");

        let mut perms = fs::metadata(&file).unwrap().permissions();
        perms.set_readonly(true);
        fs::set_permissions(&file, perms).unwrap();

        let err = atomic_write_text(&file, "overwrite attempt");
        assert!(matches!(err, Err(AppError::ReadOnly(_))));
        assert_eq!(fs::read_to_string(&file).unwrap(), "initial");

        // 恢复写权限以便 TempDir 正常清理
        let mut reset = fs::metadata(&file).unwrap().permissions();
        reset.set_readonly(false);
        fs::set_permissions(&file, reset).unwrap();
    }

    #[test]
    fn normalizes_imported_markdown_filenames() {
        assert_eq!(normalize_imported_markdown_filename("note.md"), "note.md");
        assert_eq!(
            normalize_imported_markdown_filename("GUIDE.MARKDOWN"),
            "GUIDE.MARKDOWN"
        );
        assert_eq!(normalize_imported_markdown_filename("memo.txt"), "memo.md");
        assert_eq!(normalize_imported_markdown_filename("MEMO.TXT"), "MEMO.md");
        assert_eq!(normalize_imported_markdown_filename("README"), "README.md");
        assert_eq!(
            normalize_imported_markdown_filename("dir/sub:name*.txt"),
            "sub_name_.md"
        );
        assert_eq!(normalize_imported_markdown_filename("..."), "imported.md");
        assert_eq!(normalize_imported_markdown_filename("   "), "imported.md");
    }

    #[test]
    fn imports_markdown_with_content_dedupe_and_increment() {
        let temp = TempDir::new().unwrap();
        let root = temp.path();

        let first = import_markdown_with_dedupe(root, "plan.txt", "# Plan v1").unwrap();
        assert_eq!(first.name, "plan.md");
        assert_eq!(first.content, "# Plan v1");

        // 同名且内容完全一致时直接复用，不产生 -1.md
        let dup = import_markdown_with_dedupe(root, "plan.md", "# Plan v1").unwrap();
        assert_eq!(dup.path, first.path);
        assert_eq!(dup.name, "plan.md");
        assert!(!root.join("plan-1.md").exists());

        // 同名但内容不同时递增命名且保留原文件内容
        let second = import_markdown_with_dedupe(root, "plan.md", "# Plan v2").unwrap();
        assert_eq!(second.name, "plan-1.md");
        assert_eq!(fs::read_to_string(root.join("plan.md")).unwrap(), "# Plan v1");
        assert_eq!(
            fs::read_to_string(root.join("plan-1.md")).unwrap(),
            "# Plan v2"
        );

        // 与递增序列已有文件同内容时复用 plan-1.md，不产生 plan-2.md
        let dup_second = import_markdown_with_dedupe(root, "plan.md", "# Plan v2").unwrap();
        assert_eq!(dup_second.path, second.path);
        assert_eq!(dup_second.name, "plan-1.md");
        assert!(!root.join("plan-2.md").exists());
    }
}
