pub mod commands;
pub mod error;
pub mod external_open;
pub mod fs;
pub mod protocol;
pub mod state;
pub mod system_ui;
pub mod updater;

use std::path::PathBuf;

use state::AppState;
use tauri::{Emitter, Manager};

/// 外部双击或系统打开文件时向前端派发的事件名
pub const OPEN_FILE_EVENT: &str = "nibdown://open-file";

/// 唤醒主窗口并将外部打开的 Markdown 文档路径通知前端
fn notify_open_external_file(app: &tauri::AppHandle, path: PathBuf) {
    #[cfg(desktop)]
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }

    let _ = app.state::<AppState>().set_pending_open_file(path.clone());
    let clean_path = fs::to_clean_path_string(&path);
    let _ = app.emit(OPEN_FILE_EVENT, clean_path);
}

/// Nibdown 应用主入口（桌面端与移动端共用）
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // 桌面端单实例插件需最先注册，确保二次双击 .md 文件时复用当前窗口
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
            if let Some(path) = commands::workspace::extract_markdown_path_from_args(
                args.into_iter().skip(1),
                Some(std::path::Path::new(&cwd)),
            ) {
                notify_open_external_file(app, path);
            }
        }));
    }

    let app = builder
        .manage(AppState::new())
        .manage(updater::UpdaterState::new())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init());

    #[cfg(desktop)]
    let app = app
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());

    #[cfg(target_os = "android")]
    let app = app
        .plugin(updater::android::init_plugin())
        .plugin(external_open::init_plugin())
        .plugin(system_ui::init_plugin());

    let app = app
        .setup(|app| {
            #[cfg(desktop)]
            {
                let cwd = std::env::current_dir().ok();
                if let Some(path) = commands::workspace::extract_markdown_path_from_args(
                    std::env::args_os()
                        .skip(1)
                        .map(|arg| arg.to_string_lossy().into_owned()),
                    cwd.as_deref(),
                ) {
                    let _ = app.state::<AppState>().set_pending_open_file(path);
                }
            }
            #[cfg(not(desktop))]
            let _ = app;
            Ok(())
        })
        .register_uri_scheme_protocol("nibdown-file", |ctx, request| {
            let state = ctx.app_handle().state::<AppState>();
            protocol::handle_nibdown_file_request(&request, &state)
        })
        .invoke_handler(tauri::generate_handler![
            commands::workspace::get_app_environment,
            commands::workspace::init_mobile_workspace,
            commands::workspace::open_workspace,
            commands::workspace::list_workspace_tree,
            commands::workspace::create_file,
            commands::workspace::create_folder,
            commands::workspace::rename_entry,
            commands::workspace::delete_entry,
            commands::workspace::filter_existing_paths,
            commands::workspace::take_pending_open_file,
            commands::document::read_document,
            commands::document::save_document,
            commands::document::save_document_as,
            commands::document::import_markdown_to_mobile_root,
            commands::document::consume_pending_external_open,
            commands::assets::save_local_image,
            commands::updater::get_app_version,
            commands::updater::check_for_update,
            commands::updater::download_update,
            commands::updater::cancel_update_download,
            commands::updater::install_and_restart,
            commands::updater::can_install_apk,
            commands::updater::open_install_permission_settings,
            commands::updater::install_downloaded_apk,
            commands::system_ui::set_system_bar_theme,
            commands::system_ui::get_safe_area_insets,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Opened { urls } = event {
            let candidates = urls
                .into_iter()
                .filter_map(|url| url.to_file_path().ok())
                .map(|path| path.to_string_lossy().into_owned());
            if let Some(path) = commands::workspace::extract_markdown_path_from_args(candidates, None)
            {
                notify_open_external_file(app_handle, path);
            }
        }
        #[cfg(not(target_os = "macos"))]
        let _ = (app_handle, event);
    });
}
