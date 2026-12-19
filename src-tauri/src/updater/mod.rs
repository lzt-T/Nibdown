use std::io::Read;
use std::path::Path;
#[cfg(target_os = "android")]
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::error::{AppError, AppResult};

#[cfg(desktop)]
pub mod desktop;

#[cfg(target_os = "android")]
pub mod android;

/// 向前端推送更新下载进度的事件名
pub const UPDATE_PROGRESS_EVENT: &str = "nibdown://updater-progress";

/// Nibdown 官方 GitHub Releases 页面地址（手动下载兜底）
pub const GITHUB_RELEASES_URL: &str = "https://github.com/lzt-T/Nibdown/releases";

/// 桌面端正式版更新清单直链
#[allow(dead_code)]
pub const DESKTOP_MANIFEST_URL: &str =
    "https://github.com/lzt-T/Nibdown/releases/latest/download/latest.json";

/// Android 正式版更新清单直链
#[allow(dead_code)]
pub const ANDROID_MANIFEST_URL: &str =
    "https://github.com/lzt-T/Nibdown/releases/latest/download/android-latest.json";

/// 检查更新请求超时时间（秒）
#[allow(dead_code)]
pub const CHECK_TIMEOUT_SECS: u64 = 10;

/// 下载连接超时时间（秒）
#[allow(dead_code)]
pub const DOWNLOAD_CONNECT_TIMEOUT_SECS: u64 = 15;

/// Android 缓存更新包目录名（位于 app_cache_dir 下）
#[allow(dead_code)]
pub const ANDROID_UPDATES_DIR: &str = "updates";

/// 更新检查结果（桌面端与 Android 统一返回结构）
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub available: bool,
    pub version: Option<String>,
    pub notes: Option<String>,
    pub pub_date: Option<String>,
    pub release_url: String,
    /// 当前运行形态是否支持应用内自动下载/安装（例如 Linux 非 AppImage 为 false）
    pub can_auto_install: bool,
    pub size_bytes: Option<u64>,
    pub version_code: Option<i64>,
    pub platform: &'static str,
}

/// 下载进度事件载荷
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressEvent {
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub percent: Option<u8>,
}

/// Android `android-latest.json` 清单结构
#[derive(Debug, Clone, Deserialize)]
pub struct AndroidUpdateManifest {
    pub version: String,
    #[serde(rename = "versionCode")]
    pub version_code: i64,
    #[serde(default)]
    pub notes: Option<String>,
    #[serde(default)]
    pub pub_date: Option<String>,
    pub url: String,
    pub sha256: String,
    pub size: u64,
}

/// 跨平台更新状态（存放待安装句柄、取消标记与缓存的下载产物）
pub struct UpdaterState {
    pub cancel_flag: Mutex<Arc<AtomicBool>>,
    #[cfg(desktop)]
    pub desktop_pending: Mutex<Option<desktop::PendingDesktopUpdate>>,
    #[cfg(target_os = "android")]
    pub android_manifest: Mutex<Option<AndroidUpdateManifest>>,
    #[cfg(target_os = "android")]
    pub android_downloaded_apk: Mutex<Option<PathBuf>>,
}

impl Default for UpdaterState {
    fn default() -> Self {
        Self::new()
    }
}

impl UpdaterState {
    /// 创建默认更新状态
    pub fn new() -> Self {
        Self {
            cancel_flag: Mutex::new(Arc::new(AtomicBool::new(false))),
            #[cfg(desktop)]
            desktop_pending: Mutex::new(None),
            #[cfg(target_os = "android")]
            android_manifest: Mutex::new(None),
            #[cfg(target_os = "android")]
            android_downloaded_apk: Mutex::new(None),
        }
    }

    /// 重置并返回用于本次下载任务的新取消标记
    pub fn begin_download_token(&self) -> AppResult<Arc<AtomicBool>> {
        let token = Arc::new(AtomicBool::new(false));
        let mut guard = self
            .cancel_flag
            .lock()
            .map_err(|_| AppError::Internal("更新取消状态锁已损坏".to_string()))?;
        guard.store(true, Ordering::SeqCst);
        *guard = Arc::clone(&token);
        Ok(token)
    }

    /// 触发当前下载任务的取消标记
    pub fn cancel_active_download(&self) -> AppResult<()> {
        let guard = self
            .cancel_flag
            .lock()
            .map_err(|_| AppError::Internal("更新取消状态锁已损坏".to_string()))?;
        guard.store(true, Ordering::SeqCst);
        Ok(())
    }
}

/// 返回当前运行平台标签
pub fn current_platform_label() -> &'static str {
    if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "android") {
        "android"
    } else if cfg!(target_os = "ios") {
        "ios"
    } else {
        "linux"
    }
}

/// 计算进度百分比（缺少总字节数时返回 None）
pub fn compute_progress_percent(downloaded: u64, total: Option<u64>) -> Option<u8> {
    let total = total.filter(|&v| v > 0)?;
    let pct = ((downloaded as u128).saturating_mul(100) / (total as u128)).min(100);
    Some(pct as u8)
}

/// 解析正式版语义化版本号（major.minor.patch），忽略可选前导 `v`
pub fn parse_stable_semver(input: &str) -> Option<(u64, u64, u64)> {
    let trimmed = input.trim();
    let without_v = trimmed.strip_prefix('v').unwrap_or(trimmed);
    // 正式版比较忽略构建元数据；带预发布后缀的版本不作为正式版候选
    let core = without_v.split('+').next()?;
    if core.contains('-') {
        return None;
    }
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next()?.parse::<u64>().ok()?;
    let patch = parts.next()?.parse::<u64>().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some((major, minor, patch))
}

/// 判断候选版本是否严格高于当前版本（仅接受正式版语义化版本）
pub fn is_newer_version(current: &str, candidate: &str) -> bool {
    match (parse_stable_semver(current), parse_stable_semver(candidate)) {
        (Some(cur), Some(next)) => next > cur,
        _ => false,
    }
}

/// 计算文件 SHA-256 小写十六进制摘要
pub fn compute_file_sha256(path: &Path) -> AppResult<String> {
    let mut file = std::fs::File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(format!("{:x}", hasher.finalize()))
}

/// 校验文件 SHA-256 摘要是否与清单一致（大小写不敏感）
pub fn verify_sha256_file(path: &Path, expected_hex: &str) -> AppResult<()> {
    let expected = expected_hex.trim().to_ascii_lowercase();
    if expected.len() != 64 || !expected.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err(AppError::UpdateChecksumMismatch(
            "清单中的 SHA-256 摘要格式无效".to_string(),
        ));
    }
    let actual = compute_file_sha256(path)?;
    if actual != expected {
        return Err(AppError::UpdateChecksumMismatch(format!(
            "期望 {expected}，实际 {actual}"
        )));
    }
    Ok(())
}

/// 清理更新缓存目录中除 `keep_filename` 外的历史 APK 文件
#[allow(dead_code)]
pub fn cleanup_stale_apks(dir: &Path, keep_filename: Option<&str>) -> std::io::Result<()> {
    if !dir.exists() {
        return Ok(());
    }
    for entry in std::fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if keep_filename == Some(name) {
            continue;
        }
        if name.ends_with(".apk") || name.ends_with(".apk.part") {
            let _ = std::fs::remove_file(path);
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn compares_stable_semver_versions_correctly() {
        assert!(is_newer_version("0.1.0", "0.2.0"));
        assert!(is_newer_version("0.1.0", "v0.1.1"));
        assert!(is_newer_version("0.9.9", "1.0.0"));
        assert!(!is_newer_version("0.2.0", "0.2.0"));
        assert!(!is_newer_version("0.2.0", "0.1.9"));
        assert!(!is_newer_version("0.1.0", "0.2.0-beta.1"));
        assert!(!is_newer_version("0.1.0", "invalid"));
    }

    #[test]
    fn computes_and_verifies_file_sha256() {
        let dir = TempDir::new().unwrap();
        let file_path = dir.path().join("sample.apk");
        std::fs::write(&file_path, b"nibdown-apk").unwrap();

        let digest = compute_file_sha256(&file_path).unwrap();
        assert_eq!(digest.len(), 64);
        assert!(verify_sha256_file(&file_path, &digest.to_ascii_uppercase()).is_ok());

        let wrong = "0".repeat(64);
        assert!(matches!(
            verify_sha256_file(&file_path, &wrong),
            Err(AppError::UpdateChecksumMismatch(_))
        ));
    }

    #[test]
    fn parses_android_manifest_json() {
        let raw = r#"{
            "version": "0.2.0",
            "versionCode": 2000,
            "notes": "Bug fixes",
            "pub_date": "2026-12-20T08:00:00Z",
            "url": "https://github.com/lzt-T/Nibdown/releases/download/v0.2.0/Nibdown_0.2.0_android_universal.apk",
            "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            "size": 1024
        }"#;
        let parsed: AndroidUpdateManifest = serde_json::from_str(raw).unwrap();
        assert_eq!(parsed.version, "0.2.0");
        assert_eq!(parsed.version_code, 2000);
        assert_eq!(parsed.size, 1024);
    }

    #[test]
    fn cleans_stale_apks_and_preserves_target() {
        let dir = TempDir::new().unwrap();
        let old_apk = dir.path().join("Nibdown_0.1.0.apk");
        let part_apk = dir.path().join("Nibdown_0.2.0.apk.part");
        let keep_apk = dir.path().join("Nibdown_0.2.0.apk");
        let unrelated = dir.path().join("note.md");

        std::fs::write(&old_apk, b"old").unwrap();
        std::fs::write(&part_apk, b"part").unwrap();
        std::fs::write(&keep_apk, b"new").unwrap();
        std::fs::write(&unrelated, b"keep").unwrap();

        cleanup_stale_apks(dir.path(), Some("Nibdown_0.2.0.apk")).unwrap();
        assert!(!old_apk.exists());
        assert!(!part_apk.exists());
        assert!(keep_apk.exists());
        assert!(unrelated.exists());
    }
}
