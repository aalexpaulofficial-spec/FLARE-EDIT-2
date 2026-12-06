//! Live editor updates for FLARE EDIT for Windows — new transitions, titles, effects, filters,
//! split screens, AI tools and fixes without reinstalling the app.
//!
//! The app ships an editor build inside it (the embedded assets). Newer compatible editor builds
//! are published on the website as a *signed pack*:
//!
//!   https://flareedit.com/desktop/editor/manifest.json      { build, minShell, shellApi, files: [{ p, h, s }] }
//!   https://flareedit.com/desktop/editor/manifest.json.sig  minisign signature (same key as app updates)
//!   https://flareedit.com/desktop/editor/files/<sha256>     changed files, content-addressed
//!
//! Safety rules:
//! - the manifest must carry a valid signature from the key compiled into the app (tauri.conf.json
//!   › plugins.updater.pubkey) — anything else is ignored;
//! - every file is checked against the SHA-256 and size in that signed manifest before it is kept;
//! - a pack is switched on only after ALL its files are present and verified (state written atomically);
//! - packs that need a newer app (minShell / shellApi) are skipped — those changes come with a native
//!   (signed installer) update instead;
//! - a new pack must report "running" (editor_update_ready) — if the app is started twice without that,
//!   it rolls back to the previous pack (or the built-in editor) by itself.
//!
//! Files are served from the same `tauri.localhost` origin as the built-in editor, so sign-in,
//! settings and saved projects (WebView2 profile) are untouched by editor updates.

use std::borrow::Cow;
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use tauri::utils::assets::{AssetKey, AssetsIter, CspHash};
use tauri::{Assets, Manager, State, Wry};
type R = Wry;

/// Editor ↔ app interface version. A pack whose `shellApi` is higher needs a native update first.
pub const SHELL_API: u64 = 1;
const FEED: &str = "https://flareedit.com/desktop/editor/";
const SITE: &str = "https://flareedit.com";
const KEEP_HISTORY: usize = 60;

/* ------------------------------------------------------------------ */
/* Stored state                                                       */
/* ------------------------------------------------------------------ */
#[derive(Serialize, Deserialize, Default, Clone)]
struct UpdState {
    active: Option<String>,
    previous: Option<String>,
    #[serde(default)]
    pending: bool,
    #[serde(default)]
    attempts: u32,
}

#[derive(Serialize, Deserialize, Clone)]
struct Pack {
    build: String,
    #[serde(default)]
    notes: String,
    #[serde(default)]
    time: String,
    #[serde(rename = "minShell", default)]
    min_shell: String,
    /// path → sha256 of every file that differs from the built-in editor
    overlay: HashMap<String, String>,
}

#[derive(Deserialize)]
struct ManifestFile {
    p: String,
    h: String,
    s: u64,
}
#[derive(Deserialize)]
struct Manifest {
    #[serde(default)]
    schema: u64,
    build: String,
    #[serde(default)]
    time: String,
    #[serde(default)]
    notes: String,
    #[serde(rename = "minShell", default)]
    min_shell: String,
    #[serde(rename = "shellApi", default)]
    shell_api: u64,
    files: Vec<ManifestFile>,
}

struct Active {
    build: String,
    files: HashMap<String, PathBuf>,
}

pub struct Shared {
    inner: Box<dyn Assets<R>>,
    active: RwLock<Option<Active>>,
    dir: PathBuf,
    shell: semver::Version,
    embedded_build: String,
    busy: std::sync::Mutex<bool>,
}
pub type SharedState = Arc<Shared>;

/* ------------------------------------------------------------------ */
/* Asset provider: active pack first, then the built-in editor        */
/* ------------------------------------------------------------------ */
pub struct OverlayAssets(SharedState);

impl Assets<R> for OverlayAssets {
    fn get(&self, key: &AssetKey) -> Option<Cow<'_, [u8]>> {
        let path = self.0.active.read().ok().and_then(|g| g.as_ref().and_then(|a| a.files.get(key.as_ref()).cloned()));
        if let Some(p) = path {
            if let Ok(bytes) = fs::read(&p) {
                return Some(Cow::Owned(bytes));
            }
        }
        self.0.inner.get(key)
    }
    fn iter(&self) -> Box<AssetsIter<'_>> {
        self.0.inner.iter()
    }
    fn csp_hashes(&self, html_path: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        self.0.inner.csp_hashes(html_path)
    }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */
fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}
fn read_json<T: for<'de> Deserialize<'de>>(p: &Path) -> Option<T> {
    fs::read(p).ok().and_then(|b| serde_json::from_slice(&b).ok())
}
/// Write via a temp file + rename so a crash never leaves a half-written file.
fn write_json<T: Serialize>(p: &Path, v: &T) -> std::io::Result<()> {
    if let Some(d) = p.parent() {
        fs::create_dir_all(d)?;
    }
    let tmp = p.with_extension("tmp");
    {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(&serde_json::to_vec_pretty(v).unwrap_or_default())?;
        f.sync_all()?;
    }
    fs::rename(&tmp, p)
}
fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
fn sha256(bytes: &[u8]) -> String {
    hex(&Sha256::digest(bytes))
}
fn safe_build(b: &str) -> bool {
    !b.is_empty() && b.len() < 64 && b.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-')
}
fn safe_path(p: &str) -> bool {
    p.starts_with('/') && !p.contains("..") && !p.contains('\\') && p.len() < 400
}
fn is_hash(h: &str) -> bool {
    h.len() == 64 && h.chars().all(|c| c.is_ascii_hexdigit())
}
/// "20261206.142233-abc1234" → "20261206.142233" (sortable part).
fn stamp(build: &str) -> &str {
    build.split('-').next().unwrap_or(build)
}
fn newer(a: &str, b: &str) -> bool {
    stamp(a) > stamp(b)
}

impl Shared {
    fn state_path(&self) -> PathBuf {
        self.dir.join("state.json")
    }
    fn pack_path(&self, build: &str) -> PathBuf {
        self.dir.join("packs").join(format!("{build}.json"))
    }
    fn blob(&self, h: &str) -> PathBuf {
        self.dir.join("blobs").join(h)
    }
    fn state(&self) -> UpdState {
        read_json(&self.state_path()).unwrap_or_default()
    }
    fn save_state(&self, s: &UpdState) {
        let _ = write_json(&self.state_path(), s);
    }
    fn history(&self) -> Vec<Value> {
        read_json(&self.dir.join("history.json")).unwrap_or_default()
    }
    fn log(&self, kind: &str, build: &str, result: &str, detail: &str) {
        let mut h = self.history();
        h.insert(0, json!({ "at": now(), "kind": kind, "build": build, "result": result, "detail": detail }));
        h.truncate(KEEP_HISTORY);
        let _ = write_json(&self.dir.join("history.json"), &h);
    }
    /// A pack usable on this app: compatible, newer than the built-in editor, all files present.
    fn load_pack(&self, build: &str) -> Option<Active> {
        if !safe_build(build) {
            return None;
        }
        let pack: Pack = read_json(&self.pack_path(build))?;
        if !newer(&pack.build, &self.embedded_build) {
            return None; // the app itself now carries this editor build or a newer one
        }
        if let Ok(min) = semver::Version::parse(&pack.min_shell) {
            if self.shell < min {
                return None;
            }
        }
        let mut files = HashMap::new();
        for (p, h) in &pack.overlay {
            let b = self.blob(h);
            if !b.is_file() {
                return None;
            }
            files.insert(p.clone(), b);
        }
        Some(Active { build: pack.build, files })
    }
    fn current_build(&self) -> String {
        self.active.read().ok().and_then(|g| g.as_ref().map(|a| a.build.clone())).unwrap_or_else(|| self.embedded_build.clone())
    }
}

/* ------------------------------------------------------------------ */
/* Start-up: pick the editor build, with automatic rollback           */
/* ------------------------------------------------------------------ */
pub fn install(ctx: &mut tauri::Context<R>) -> SharedState {
    let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
    let dir = base.join(&ctx.config().identifier).join("editor-updates");
    let shell = ctx.package_info().version.clone();
    // Placeholder while we take the built-in assets out of the context.
    let inner = ctx.set_assets(Box::new(EmptyAssets));
    let embedded_build = inner
        .get(&AssetKey::from("/version.json"))
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .and_then(|v| v.get("build").and_then(|b| b.as_str()).map(String::from))
        .unwrap_or_else(|| "0".into());
    let shared = Arc::new(Shared { inner, active: RwLock::new(None), dir, shell, embedded_build, busy: std::sync::Mutex::new(false) });

    let mut st = shared.state();
    // A new pack that never reported "running" in two starts → roll back.
    if st.pending && st.attempts >= 2 {
        let bad = st.active.clone().unwrap_or_default();
        shared.log("editor", &bad, "rolled-back", "The new editor version didn't start; went back to the previous one.");
        st.active = st.previous.take();
        st.pending = false;
        st.attempts = 0;
    }
    if st.pending {
        st.attempts += 1;
    }
    let mut chosen = st.active.as_deref().and_then(|b| shared.load_pack(b));
    if chosen.is_none() && st.active.is_some() {
        // Missing files, incompatible, or the app now includes a newer editor: use the next best.
        chosen = st.previous.as_deref().and_then(|b| shared.load_pack(b));
        if chosen.is_none() {
            st.active = None;
            st.pending = false;
        }
    }
    shared.save_state(&st);
    *shared.active.write().unwrap() = chosen;
    ctx.set_assets(Box::new(OverlayAssets(shared.clone())));
    shared
}

struct EmptyAssets;
impl Assets<R> for EmptyAssets {
    fn get(&self, _: &AssetKey) -> Option<Cow<'_, [u8]>> {
        None
    }
    fn iter(&self) -> Box<AssetsIter<'_>> {
        Box::new(std::iter::empty())
    }
    fn csp_hashes(&self, _: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        Box::new(std::iter::empty())
    }
}

/* ------------------------------------------------------------------ */
/* Signature + download                                               */
/* ------------------------------------------------------------------ */
fn pubkey(app: &tauri::AppHandle<R>) -> Result<String, String> {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|u| u.get("pubkey"))
        .and_then(|k| k.as_str())
        .map(String::from)
        .ok_or_else(|| "No update key in this app.".into())
}
fn verify(data: &[u8], sig_b64: &str, key_b64: &str) -> Result<(), String> {
    let b64 = base64::engine::general_purpose::STANDARD;
    let key = String::from_utf8(b64.decode(key_b64.trim()).map_err(|_| "bad key")?).map_err(|_| "bad key")?;
    let sig = String::from_utf8(b64.decode(sig_b64.trim()).map_err(|_| "bad signature encoding")?).map_err(|_| "bad signature")?;
    let pk = minisign_verify::PublicKey::decode(&key).map_err(|_| "bad key")?;
    let s = minisign_verify::Signature::decode(&sig).map_err(|_| "bad signature")?;
    pk.verify(data, &s, true).map_err(|_| "signature does not match — update rejected".to_string())
}
fn feed() -> String {
    #[cfg(debug_assertions)]
    if let Ok(f) = std::env::var("FLARE_EDITOR_FEED") {
        return f;
    }
    FEED.to_string()
}
fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(120))
        .user_agent("FLARE-EDIT-desktop")
        .build()
        .map_err(|e| e.to_string())
}
async fn get(c: &reqwest::Client, url: &str) -> Result<Vec<u8>, String> {
    let r = c.get(url).header("Cache-Control", "no-cache").send().await.map_err(|e| format!("network: {e}"))?;
    if !r.status().is_success() {
        return Err(format!("{} for {url}", r.status()));
    }
    r.bytes().await.map(|b| b.to_vec()).map_err(|e| format!("network: {e}"))
}

/// Hashes of the built-in editor files, cached per app version (hashing runs once).
fn embedded_hashes(sh: &Shared, paths: &[&str]) -> HashMap<String, String> {
    let cache = sh.dir.join(format!("embedded-{}.json", sh.embedded_build));
    let mut map: HashMap<String, String> = read_json(&cache).unwrap_or_default();
    let mut changed = false;
    for p in paths {
        if map.contains_key(*p) {
            continue;
        }
        let h = sh.inner.get(&AssetKey::from(*p)).map(|b| sha256(&b)).unwrap_or_default();
        map.insert(p.to_string(), h);
        changed = true;
    }
    if changed {
        let _ = write_json(&cache, &map);
    }
    map
}

/* ------------------------------------------------------------------ */
/* Commands                                                           */
/* ------------------------------------------------------------------ */
#[tauri::command]
pub fn editor_update_status(app: tauri::AppHandle<R>, sh: State<'_, SharedState>) -> Value {
    let st = sh.state();
    let pack = st.active.as_deref().and_then(|b| read_json::<Pack>(&sh.pack_path(b)));
    json!({
        "appVersion": app.package_info().version.to_string(),
        "shellApi": SHELL_API,
        "builtInBuild": sh.embedded_build,
        "editorBuild": sh.current_build(),
        "editorNotes": pack.as_ref().map(|p| p.notes.clone()).unwrap_or_default(),
        "editorTime": pack.as_ref().map(|p| p.time.clone()).unwrap_or_default(),
        "pending": st.pending,
        "canRollBack": st.active.is_some(),
        "history": sh.history(),
    })
}

/// Look for a newer compatible editor; when `apply`, download + verify + switch it on.
#[tauri::command]
pub async fn editor_update_check(app: tauri::AppHandle<R>, apply: bool) -> Result<Value, String> {
    let sh = app.state::<SharedState>().inner().clone();
    {
        let mut b = sh.busy.lock().map_err(|_| "busy")?;
        if *b {
            return Err("An editor update is already in progress.".into());
        }
        *b = true;
    }
    let res = run_check(&app, &sh, apply).await;
    *sh.busy.lock().unwrap() = false;
    if let Err(e) = &res {
        if apply {
            sh.log("editor", "", "failed", e);
        }
    }
    res
}

async fn run_check(app: &tauri::AppHandle<R>, sh: &SharedState, apply: bool) -> Result<Value, String> {
    let c = client()?;
    let base = feed();
    let raw = get(&c, &format!("{base}manifest.json")).await?;
    let sig = get(&c, &format!("{base}manifest.json.sig")).await?;
    verify(&raw, &String::from_utf8_lossy(&sig), &pubkey(app)?)?;
    let m: Manifest = serde_json::from_slice(&raw).map_err(|_| "The update manifest is unreadable.")?;
    if m.schema > 1 || !safe_build(&m.build) {
        return Ok(json!({ "available": false, "reason": "needs-app-update", "latest": m.build }));
    }
    let current = sh.current_build();
    let compatible = m.shell_api <= SHELL_API && semver::Version::parse(&m.min_shell).map(|v| sh.shell >= v).unwrap_or(true);
    let available = newer(&m.build, &current);
    let info = json!({ "available": available && compatible, "latest": m.build, "notes": m.notes, "time": m.time, "current": current, "compatible": compatible, "minShell": m.min_shell });
    if !available {
        return Ok(info);
    }
    if !compatible {
        return Ok(json!({ "available": false, "reason": "needs-app-update", "latest": m.build, "minShell": m.min_shell, "notes": m.notes }));
    }
    if !apply {
        return Ok(info);
    }

    // Work out which files differ from the built-in editor and fetch only those.
    for f in &m.files {
        if !safe_path(&f.p) || !is_hash(&f.h) {
            return Err(format!("Rejected an unsafe file entry: {}", f.p));
        }
    }
    let paths: Vec<&str> = m.files.iter().map(|f| f.p.as_str()).collect();
    let sh2 = sh.clone();
    let owned: Vec<String> = paths.iter().map(|s| s.to_string()).collect();
    let emb = tauri::async_runtime::spawn_blocking(move || {
        let refs: Vec<&str> = owned.iter().map(|s| s.as_str()).collect();
        embedded_hashes(&sh2, &refs)
    })
    .await
    .map_err(|e| e.to_string())?;
    fs::create_dir_all(sh.dir.join("blobs")).map_err(|e| e.to_string())?;
    let mut overlay = HashMap::new();
    for f in &m.files {
        if emb.get(&f.p).map(|h| h == &f.h).unwrap_or(false) {
            continue; // same bytes as the built-in editor
        }
        let dest = sh.blob(&f.h);
        let ok = fs::read(&dest).map(|b| b.len() as u64 == f.s && sha256(&b) == f.h).unwrap_or(false);
        if !ok {
            // Content-addressed copy first, then the website's own path (both verified the same way).
            let mut bytes = get(&c, &format!("{base}files/{}", f.h)).await;
            if bytes.as_ref().map(|b| sha256(b) != f.h).unwrap_or(true) {
                bytes = get(&c, &format!("{SITE}{}", f.p)).await;
            }
            let bytes = bytes?;
            if bytes.len() as u64 != f.s || sha256(&bytes) != f.h {
                return Err(format!("{} failed its integrity check — update rejected.", f.p));
            }
            let tmp = dest.with_extension("part");
            fs::write(&tmp, &bytes).map_err(|e| e.to_string())?;
            fs::rename(&tmp, &dest).map_err(|e| e.to_string())?;
        }
        overlay.insert(f.p.clone(), f.h.clone());
    }

    // Everything verified → store the pack and switch it on (takes effect on the next page load).
    let pack = Pack { build: m.build.clone(), notes: m.notes.clone(), time: m.time.clone(), min_shell: m.min_shell.clone(), overlay };
    write_json(&sh.pack_path(&pack.build), &pack).map_err(|e| e.to_string())?;
    let act = sh.load_pack(&pack.build).ok_or("The downloaded editor could not be prepared.")?;
    let mut st = sh.state();
    if st.active.as_deref() != Some(&pack.build) {
        st.previous = st.active.clone();
    }
    st.active = Some(pack.build.clone());
    st.pending = true;
    st.attempts = 0;
    sh.save_state(&st);
    *sh.active.write().unwrap() = Some(act);
    sh.log("editor", &pack.build, "installed", &format!("from {current}"));
    prune(sh, &st);
    Ok(json!({ "available": true, "installed": true, "latest": pack.build, "notes": pack.notes, "time": pack.time, "current": current }))
}

/// Remove stored packs/files no longer needed (keeps the active and previous pack).
fn prune(sh: &Shared, st: &UpdState) {
    let keep_builds: Vec<String> = [st.active.clone(), st.previous.clone()].into_iter().flatten().collect();
    let mut keep_blobs = std::collections::HashSet::new();
    for b in &keep_builds {
        if let Some(p) = read_json::<Pack>(&sh.pack_path(b)) {
            keep_blobs.extend(p.overlay.values().cloned());
        }
    }
    if let Ok(rd) = fs::read_dir(sh.dir.join("packs")) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().trim_end_matches(".json").to_string();
            if !keep_builds.contains(&name) {
                let _ = fs::remove_file(e.path());
            }
        }
    }
    if let Ok(rd) = fs::read_dir(sh.dir.join("blobs")) {
        for e in rd.flatten() {
            if !keep_blobs.contains(&e.file_name().to_string_lossy().to_string()) {
                let _ = fs::remove_file(e.path());
            }
        }
    }
}

/// The editor started fine on the active pack — keep it.
#[tauri::command]
pub fn editor_update_ready(sh: State<'_, SharedState>) {
    let mut st = sh.state();
    if st.pending {
        st.pending = false;
        st.attempts = 0;
        sh.save_state(&st);
        sh.log("editor", &sh.current_build(), "running", "Started successfully.");
    }
}

/// Go back to the previous editor version (or the one built into the app).
#[tauri::command]
pub fn editor_update_rollback(sh: State<'_, SharedState>) -> Value {
    let mut st = sh.state();
    let from = sh.current_build();
    let prev = st.previous.take();
    let act = prev.as_deref().and_then(|b| sh.load_pack(b));
    st.active = act.as_ref().map(|a| a.build.clone());
    st.pending = false;
    st.attempts = 0;
    sh.save_state(&st);
    *sh.active.write().unwrap() = act;
    let to = sh.current_build();
    sh.log("editor", &to, "rolled-back", &format!("from {from} (by you)"));
    json!({ "editorBuild": to })
}

/// Record a native (installer) update result from the UI, for the update history.
#[tauri::command]
pub fn editor_update_note(sh: State<'_, SharedState>, kind: String, build: String, result: String, detail: String) {
    let k = if kind == "app" { "app" } else { "editor" };
    sh.log(k, &build.chars().take(40).collect::<String>(), &result.chars().take(20).collect::<String>(), &detail.chars().take(300).collect::<String>());
}
