use std::path::{Path, PathBuf};
use std::sync::RwLock;

use crate::error::{AppError, AppResult};

/// 当前进程内已授权访问的目录边界
#[derive(Debug, Default)]
struct AuthorizedRoots {
    workspace_root: Option<PathBuf>,
    active_document_dir: Option<PathBuf>,
    mobile_docs_root: Option<PathBuf>,
}

/// 全局应用状态：维护自定义协议、文件命令的最小目录授权范围及待打开文档队列
#[derive(Debug, Default)]
pub struct AppState {
    roots: RwLock<AuthorizedRoots>,
    pending_open_file: RwLock<Option<PathBuf>>,
}

impl AppState {
    /// 创建空状态实例
    pub fn new() -> Self {
        Self::default()
    }

    /// 更新当前打开的工作区根目录（传入路径需存在且为目录）
    pub fn set_workspace_root(&self, path: Option<&Path>) -> AppResult<Option<PathBuf>> {
        let canonical = match path {
            Some(p) => Some(canonicalize_dir(p)?),
            None => None,
        };
        let mut guard = self
            .roots
            .write()
            .map_err(|_| AppError::Internal("授权状态锁已损坏".to_string()))?;
        guard.workspace_root = canonical.clone();
        Ok(canonical)
    }

    /// 更新当前活动单文件所在目录（传入目录需存在）
    pub fn set_active_document_dir(&self, path: Option<&Path>) -> AppResult<Option<PathBuf>> {
        let canonical = match path {
            Some(p) => Some(canonicalize_dir(p)?),
            None => None,
        };
        let mut guard = self
            .roots
            .write()
            .map_err(|_| AppError::Internal("授权状态锁已损坏".to_string()))?;
        guard.active_document_dir = canonical.clone();
        Ok(canonical)
    }

    /// 设置移动端应用沙盒文档根目录
    pub fn set_mobile_docs_root(&self, path: &Path) -> AppResult<PathBuf> {
        let canonical = canonicalize_dir(path)?;
        let mut guard = self
            .roots
            .write()
            .map_err(|_| AppError::Internal("授权状态锁已损坏".to_string()))?;
        guard.mobile_docs_root = Some(canonical.clone());
        Ok(canonical)
    }

    /// 读取当前移动端文档根目录
    pub fn mobile_docs_root(&self) -> AppResult<Option<PathBuf>> {
        let guard = self
            .roots
            .read()
            .map_err(|_| AppError::Internal("授权状态锁已损坏".to_string()))?;
        Ok(guard.mobile_docs_root.clone())
    }

    /// 读取当前工作区根目录
    pub fn workspace_root(&self) -> AppResult<Option<PathBuf>> {
        let guard = self
            .roots
            .read()
            .map_err(|_| AppError::Internal("授权状态锁已损坏".to_string()))?;
        Ok(guard.workspace_root.clone())
    }

    /// 记录待由前端打开的外部启动文档路径（覆盖旧值）
    pub fn set_pending_open_file(&self, path: PathBuf) -> AppResult<()> {
        let mut guard = self
            .pending_open_file
            .write()
            .map_err(|_| AppError::Internal("待打开文档状态锁已损坏".to_string()))?;
        *guard = Some(path);
        Ok(())
    }

    /// 取出并清空当前待打开的外部启动文档路径
    pub fn take_pending_open_file(&self) -> AppResult<Option<PathBuf>> {
        let mut guard = self
            .pending_open_file
            .write()
            .map_err(|_| AppError::Internal("待打开文档状态锁已损坏".to_string()))?;
        Ok(guard.take())
    }

    /// 校验目标路径（需已规范化，或由本函数规范化）是否位于任一授权根目录内
    pub fn ensure_path_authorized(&self, target: &Path) -> AppResult<PathBuf> {
        let canonical = std::fs::canonicalize(target).map_err(|e| {
            if e.kind() == std::io::ErrorKind::NotFound {
                AppError::NotFound(target.display().to_string())
            } else {
                AppError::Io(e)
            }
        })?;
        if self.is_canonical_authorized(&canonical)? {
            Ok(canonical)
        } else {
            Err(AppError::PathNotAuthorized(target.display().to_string()))
        }
    }

    /// 校验尚未创建的目标路径（通过其父目录规范化）是否位于任一授权根目录内
    pub fn ensure_new_target_authorized(&self, target: &Path) -> AppResult<PathBuf> {
        let parent = target
            .parent()
            .ok_or_else(|| AppError::InvalidPath(target.display().to_string()))?;
        let file_name = target
            .file_name()
            .ok_or_else(|| AppError::InvalidPath(target.display().to_string()))?;
        let canonical_parent = std::fs::canonicalize(parent).map_err(|e| {
            if e.kind() == std::io::ErrorKind::NotFound {
                AppError::NotFound(parent.display().to_string())
            } else {
                AppError::Io(e)
            }
        })?;
        if !self.is_canonical_authorized(&canonical_parent)? {
            return Err(AppError::PathNotAuthorized(target.display().to_string()));
        }
        Ok(canonical_parent.join(file_name))
    }

    /// 检查已经过 `canonicalize` 的路径是否落入任意授权根目录下
    pub fn is_canonical_authorized(&self, canonical_target: &Path) -> AppResult<bool> {
        let guard = self
            .roots
            .read()
            .map_err(|_| AppError::Internal("授权状态锁已损坏".to_string()))?;
        let candidates = [
            guard.workspace_root.as_deref(),
            guard.active_document_dir.as_deref(),
            guard.mobile_docs_root.as_deref(),
        ];
        let authorized = candidates
            .into_iter()
            .flatten()
            .any(|root| canonical_target.starts_with(root));
        Ok(authorized)
    }
}

/// 规范化目录路径并确认其为可读目录
fn canonicalize_dir(path: &Path) -> AppResult<PathBuf> {
    let canonical = std::fs::canonicalize(path).map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            AppError::NotFound(path.display().to_string())
        } else {
            AppError::Io(e)
        }
    })?;
    if !canonical.is_dir() {
        return Err(AppError::InvalidPath(format!(
            "路径不是目录: {}",
            path.display()
        )));
    }
    Ok(canonical)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn authorizes_paths_only_within_configured_roots() {
        let workspace = TempDir::new().unwrap();
        let outside = TempDir::new().unwrap();
        let inner_file = workspace.path().join("note.md");
        std::fs::write(&inner_file, "# hello").unwrap();
        let outside_file = outside.path().join("secret.md");
        std::fs::write(&outside_file, "secret").unwrap();

        let state = AppState::new();
        assert!(state.ensure_path_authorized(&inner_file).is_err());

        state.set_workspace_root(Some(workspace.path())).unwrap();
        assert!(state.ensure_path_authorized(&inner_file).is_ok());
        assert!(matches!(
            state.ensure_path_authorized(&outside_file),
            Err(AppError::PathNotAuthorized(_))
        ));
    }

    #[test]
    fn authorizes_new_targets_by_canonical_parent() {
        let docs = TempDir::new().unwrap();
        let outside = TempDir::new().unwrap();
        let state = AppState::new();
        state.set_mobile_docs_root(docs.path()).unwrap();

        let allowed_new = docs.path().join("fresh.md");
        let denied_new = outside.path().join("escape.md");

        assert!(state.ensure_new_target_authorized(&allowed_new).is_ok());
        assert!(matches!(
            state.ensure_new_target_authorized(&denied_new),
            Err(AppError::PathNotAuthorized(_))
        ));
    }

    #[test]
    fn stores_and_consumes_pending_open_file_once() {
        let state = AppState::new();
        assert!(state.take_pending_open_file().unwrap().is_none());

        let sample = PathBuf::from("demo.md");
        state.set_pending_open_file(sample.clone()).unwrap();
        assert_eq!(state.take_pending_open_file().unwrap(), Some(sample));
        assert!(state.take_pending_open_file().unwrap().is_none());
    }
}
