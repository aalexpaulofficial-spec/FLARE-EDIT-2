//! Durable sign-in storage for the desktop app.
//!
//! The Supabase session normally lives in WebView2 localStorage, which Chromium writes to disk a few
//! seconds after each change. An app update closes FLARE EDIT abruptly (the installer takes over), so a
//! session refreshed just before "Update now" could be lost — and the old refresh token, already
//! replaced on the server, then signs the user out. These commands keep a copy of the session in the
//! app's data folder, written and flushed to disk before the call returns, so sign-in survives updates.

use std::fs;
use std::io::Write;
use std::path::PathBuf;

use tauri::{AppHandle, Manager};

fn file_for(app: &AppHandle, key: &str) -> Result<PathBuf, String> {
    if key.is_empty() || key.len() > 80 || !key.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_') {
        return Err("invalid key".into());
    }
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?.join("auth");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(format!("{key}.json")))
}

#[tauri::command]
pub fn auth_store_get(app: AppHandle, key: String) -> Result<Option<String>, String> {
    let path = file_for(&app, &key)?;
    match fs::read_to_string(&path) {
        Ok(s) => Ok(Some(s)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn auth_store_set(app: AppHandle, key: String, value: String) -> Result<(), String> {
    if value.len() > 64 * 1024 {
        return Err("value too large".into());
    }
    let path = file_for(&app, &key)?;
    let tmp = path.with_extension("tmp");
    {
        let mut f = fs::File::create(&tmp).map_err(|e| e.to_string())?;
        f.write_all(value.as_bytes()).map_err(|e| e.to_string())?;
        f.sync_all().map_err(|e| e.to_string())?;
    }
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn auth_store_remove(app: AppHandle, key: String) -> Result<(), String> {
    let path = file_for(&app, &key)?;
    match fs::remove_file(&path) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}
