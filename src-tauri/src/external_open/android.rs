use std::path::PathBuf;

use serde::Deserialize;
use tauri::plugin::{Builder, PluginHandle, TauriPlugin};
use tauri::{AppHandle, Manager, Runtime};

use crate::error::{AppError, AppResult};
use crate::external_open::{
    consume_staged_file, map_external_error, INCOMING_STAGING_DIR_NAME,
};
use crate::fs::DocumentPayload;
use crate::state::AppState;

/// Android 外部文件插件桥接句柄
pub struct AndroidExternalFileBridge<R: Runtime>(PluginHandle<R>);

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PendingExternalFileResponse {
    has_pending: bool,
    staged_path: Option<String>,
    suggested_name: Option<String>,
    error_code: Option<String>,
    error_message: Option<String>,
}

/// 初始化轻量 Android 外部文件插件，注册 `io.github.nibdown.app.ExternalFilePlugin`
pub fn init_plugin<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("nibdown-android-external-file")
        .setup(|app, api| {
            let handle =
                api.register_android_plugin("io.github.nibdown.app", "ExternalFilePlugin")?;
            app.manage(AndroidExternalFileBridge(handle));
            Ok(())
        })
        .build()
}

/// 拉取并消费 Android 原生层暂存的外部文件，完成去重导入并清理暂存副本
pub fn consume_pending_external_open(
    app: &AppHandle,
    state: &AppState,
) -> AppResult<Option<DocumentPayload>> {
    let bridge = app.state::<AndroidExternalFileBridge<tauri::Wry>>();
    let response: PendingExternalFileResponse = bridge
        .0
        .run_mobile_plugin("consumePending", ())
        .map_err(|err| AppError::ExternalFileReadFailed(format!("调用外部文件插件失败: {err}")))?;

    if !response.has_pending {
        return Ok(None);
    }

    if let Some(error_code) = response.error_code.as_deref() {
        return Err(map_external_error(error_code, response.error_message));
    }

    let staged_raw = response
        .staged_path
        .ok_or_else(|| AppError::ExternalFileReadFailed("缺少外部文件暂存路径".to_string()))?;
    let mobile_root = state
        .mobile_docs_root()?
        .ok_or_else(|| AppError::Internal("移动端文档空间尚未初始化".to_string()))?;
    let cache_dir = app
        .path()
        .app_cache_dir()
        .map_err(|err| AppError::Internal(format!("无法获取应用缓存目录: {err}")))?;
    let incoming_dir = cache_dir.join(INCOMING_STAGING_DIR_NAME);
    let suggested_name = response
        .suggested_name
        .unwrap_or_else(|| "imported.md".to_string());

    let doc = consume_staged_file(
        &PathBuf::from(staged_raw),
        &incoming_dir,
        &suggested_name,
        &mobile_root,
    )?;
    Ok(Some(doc))
}
