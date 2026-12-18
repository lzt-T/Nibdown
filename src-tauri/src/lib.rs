pub mod commands;
pub mod error;
pub mod fs;
pub mod protocol;
pub mod state;

use state::AppState;
use tauri::Manager;

/// Nibdown 应用主入口（桌面端与移动端共用）
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::new())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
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
            commands::document::read_document,
            commands::document::save_document,
            commands::document::save_document_as,
            commands::document::import_markdown_to_mobile_root,
            commands::assets::save_local_image,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
