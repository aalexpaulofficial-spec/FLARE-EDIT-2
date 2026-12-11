//! FLARE EDIT for Windows — a thin native shell around the shared web frontend (flare-edit-website).
//!
//! Everything the user sees (splash, editor, account pages) is the same React build as
//! flareedit.com, bundled inside the app and served from the local `tauri.localhost` origin —
//! no remote page is ever loaded into the app window. Native pieces live here:
//! - single instance: launching again (or opening a `flareedit://` link) focuses the open window;
//! - durable sign-in storage (auth_store.rs): the session survives abrupt closes such as updates;
//! - sign-in callback (auth.rs): Google sign-in and email confirmation finish in the browser and
//!   come back over a one-time loopback listener (http://127.0.0.1:<port>/auth-callback, RFC 8252);
//! - deep links: `flareedit://` links focus / reach the app;
//! - opener: payments and external links open in the user's default browser;
//! - account/billing API calls use the WebView's own fetch (same network stack as the browser);
//! - updater + process: signed (minisign) app updates with Update Now / Update Later in the UI;
//! - editor_update.rs: signed, verified editor updates without reinstalling, with automatic rollback.

mod auth;
mod auth_store;
mod editor_update;

use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

/// Open a legal document (terms, privacy, eula, …) in its own window. Created here rather than from
/// JavaScript so it gets the main window's WebView2 browser arguments — on Windows a webview with
/// different arguments can't share the app's WebView2 profile and silently fails to open.
#[tauri::command]
async fn open_legal(app: tauri::AppHandle, doc: String) -> Result<(), String> {
    if doc.is_empty() || doc.len() > 40 || !doc.chars().all(|c| c.is_ascii_lowercase() || c == '-') {
        return Err("unknown document".into());
    }
    for (label, w) in app.webview_windows() {
        if label.starts_with("legal-") {
            let _ = w.close();
        }
    }
    let args = app.config().app.windows.iter().find(|w| w.label == "main").and_then(|w| w.additional_browser_args.clone());
    let label = format!("legal-{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0));
    let mut b = WebviewWindowBuilder::new(&app, label, WebviewUrl::App(format!("legal.html?doc={doc}").into()))
        .title("FLARE EDIT — Legal")
        .inner_size(980.0, 760.0)
        .min_inner_size(420.0, 400.0)
        .center()
        .background_color(tauri::window::Color(20, 20, 20, 255));
    if let Some(a) = args {
        b = b.additional_browser_args(&a);
    }
    let w = b.build().map_err(|e| e.to_string())?;
    let _ = w.set_focus();
    Ok(())
}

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
            auth_store::auth_store_get,
            auth_store::auth_store_set,
            auth_store::auth_store_remove,
            open_legal,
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
