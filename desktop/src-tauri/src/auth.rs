//! Desktop sign-in callback over loopback (RFC 8252 §7.3 — the standard for native apps).
//!
//! Google sign-in and email-confirmation links finish in the user's default browser. Supabase then
//! redirects that browser to `http://127.0.0.1:<port>/auth-callback?code=…` — a one-time listener
//! opened here, bound to the loopback interface only. The code is handed to the app window, which
//! exchanges it for a session with the PKCE verifier that never left the app (so a code on its own is
//! useless to anyone else). The browser tab gets a short "return to FLARE EDIT" page.

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};

/// Each new sign-in attempt replaces the previous listener.
static GENERATION: AtomicU64 = AtomicU64::new(0);
/// The last callback, kept until a page collects it (in case it arrives mid-navigation).
static PENDING: Mutex<Option<String>> = Mutex::new(None);

const LIFETIME: Duration = Duration::from_secs(30 * 60);

/// Open a loopback listener and return its port. The app builds the redirect URL from it.
#[tauri::command]
pub fn auth_listen(app: AppHandle) -> Result<u16, String> {
    let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let gen = GENERATION.fetch_add(1, Ordering::SeqCst) + 1;
    std::thread::spawn(move || serve(app, listener, port, gen));
    Ok(port)
}

/// Collect a callback that arrived while no page was listening (returns it once).
#[tauri::command]
pub fn auth_take() -> Option<String> {
    PENDING.lock().ok()?.take()
}

/// Stop listening (sign-in cancelled in the app).
#[tauri::command]
pub fn auth_cancel() {
    GENERATION.fetch_add(1, Ordering::SeqCst);
}

fn serve(app: AppHandle, listener: TcpListener, port: u16, gen: u64) {
    let until = Instant::now() + LIFETIME;
    while Instant::now() < until && GENERATION.load(Ordering::SeqCst) == gen {
        match listener.accept() {
            Ok((stream, _)) => {
                if let Some(target) = handle(stream) {
                    let url = format!("http://127.0.0.1:{port}{target}");
                    if let Ok(mut p) = PENDING.lock() {
                        *p = Some(url.clone());
                    }
                    let _ = app.emit("auth-callback", url);
                    if let Some(w) = app.get_webview_window("main") {
                        let _ = w.unminimize();
                        let _ = w.show();
                        let _ = w.set_focus();
                    }
                    return; // one result per sign-in attempt
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => std::thread::sleep(Duration::from_millis(80)),
            Err(_) => return,
        }
    }
}

/// Answer one HTTP request. Returns the request target when it carries the sign-in result.
fn handle(mut s: TcpStream) -> Option<String> {
    let _ = s.set_nonblocking(false);
    let _ = s.set_read_timeout(Some(Duration::from_secs(5)));
    let mut buf = Vec::with_capacity(2048);
    let mut chunk = [0u8; 2048];
    while !buf.windows(4).any(|w| w == b"\r\n\r\n") && buf.len() < 16 * 1024 {
        match s.read(&mut chunk) {
            Ok(0) | Err(_) => break,
            Ok(n) => buf.extend_from_slice(&chunk[..n]),
        }
    }
    let head = String::from_utf8_lossy(&buf);
    let mut parts = head.lines().next().unwrap_or("").split_whitespace();
    let (method, target) = (parts.next().unwrap_or(""), parts.next().unwrap_or("/"));
    let path = target.split('?').next().unwrap_or("");

    if method != "GET" || path != "/auth-callback" {
        respond(&mut s, "404 Not Found", "Not found", "");
        return None;
    }
    let query = target.split_once('?').map(|(_, q)| q).unwrap_or("");
    let has = |k: &str| query.split('&').any(|kv| kv.split('=').next() == Some(k));
    if has("code") {
        // The app still has to redeem the code, so don't promise success here — it reports the outcome.
        respond(&mut s, "200 OK", "Back to FLARE EDIT", "FLARE EDIT is finishing your sign-in. You can close this tab and return to the app.");
        Some(target.to_string())
    } else if has("error") || has("error_description") {
        let cancelled = query.contains("access_denied");
        let text = if cancelled { "Sign-in was cancelled. Return to FLARE EDIT to try again." } else { "Sign-in didn’t complete. Return to FLARE EDIT to see what happened and try again." };
        respond(&mut s, "200 OK", if cancelled { "Sign-in cancelled" } else { "Sign-in didn’t complete" }, text);
        Some(target.to_string())
    } else {
        // Some errors arrive in the #fragment, which browsers don't send: bounce it into the query.
        respond(&mut s, "200 OK", "Finishing sign-in…", "");
        None
    }
}

fn respond(s: &mut TcpStream, status: &str, title: &str, text: &str) {
    let logo = include_str!("logo.b64").trim();
    let body = format!(
        r#"<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>{title} — FLARE EDIT</title>
<style>html,body{{margin:0;height:100%;background:#07040d;color:#f4f1fb;font:16px/1.5 system-ui,Segoe UI,sans-serif}}main{{min-height:100%;display:grid;place-items:center;text-align:center;padding:24px}}img{{display:inline-block;width:56px;height:56px;border-radius:14px;margin-bottom:18px}}h1{{margin:0 0 8px;font-size:26px}}p{{margin:0;color:#b9b2c9;max-width:420px}}</style></head>
<body><main><div><img src="data:image/png;base64,{logo}" alt="FLARE EDIT"><h1>{title}</h1><p>{text}</p></div></main>
<script>if(location.hash.length>1&&!location.search)location.replace('/auth-callback?'+location.hash.slice(1));</script></body></html>"#
    );
    let _ = write!(
        s,
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = s.flush();
}
