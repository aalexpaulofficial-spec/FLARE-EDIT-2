//! FLARE EDIT for Windows — a thin native shell around the shared web frontend (flare-edit-website).
//!
//! Everything the user sees (splash, editor, account pages) is the same React build as
//! flareedit.com, bundled inside the app and served from the local `tauri.localhost` origin —
//! no remote page is ever loaded into the app window. Native pieces live here:
//! - single instance: launching again (or opening a `flareedit://` link) focuses the open window;
//! - sign-in callback (auth.rs): Google sign-in and email confirmation finish in the browser and
//!   come back over a one-time loopback listener (http://127.0.0.1:<port>/auth-callback, RFC 8252);
//! - deep links: `flareedit://` links focus / reach the app;
//! - opener: payments and external links open in the user's default browser;
//! - account/billing API calls use the WebView's own fetch (same network stack as the browser);
//! - updater + process: signed (minisign) app updates with Update Now / Update Later in the UI;
//! - editor_update.rs: signed, verified editor updates without reinstalling, with automatic rollback.

mod auth;
mod editor_update;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut context = tauri::generate_context!();
    // Serve the newest verified editor pack (if any) in place of the built-in editor files.
    let editor = editor_update::install(&mut context);
    tauri::Builder::default()
        .manage(editor)
        // Must be registered first so a second launch hands its arguments to this one.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            auth::auth_listen,
            auth::auth_take,
            auth::auth_cancel,
            editor_update::editor_update_status,
            editor_update::editor_update_check,
            editor_update::editor_update_ready,
            editor_update::editor_update_rollback,
            editor_update::editor_update_note
        ])
        .setup(|app| {
            // The installer registers flareedit:// too; registering at runtime also covers dev runs.
            #[cfg(windows)]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                let _ = app.deep_link().register_all();
            }
            // Title bar shows the installed version — compiled in, so it's right online and offline.
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.set_title(&format!("FLARE EDIT v{}", app.package_info().version));
            }
            Ok(())
        })
        .run(context)
        .expect("FLARE EDIT failed to start");
}
