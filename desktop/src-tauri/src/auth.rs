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
        respond(&mut s, "404 Not Found", "err", "Not found", "");
        return None;
    }
    let query = target.split_once('?').map(|(_, q)| q).unwrap_or("");
    let has = |k: &str| query.split('&').any(|kv| kv.split('=').next() == Some(k));
    if has("code") {
        // The app still has to redeem the code, so don't promise success here — it reports the outcome.
        respond(&mut s, "200 OK", "ok", "Back to FLARE EDIT", "FLARE EDIT is finishing your sign-in — head back to the app to keep creating.");
        Some(target.to_string())
    } else if has("error") || has("error_description") {
        let cancelled = query.contains("access_denied");
        let text = if cancelled { "Sign-in was cancelled. Return to FLARE EDIT to try again." } else { "Sign-in didn’t complete. Return to FLARE EDIT to see what happened and try again." };
        respond(&mut s, "200 OK", "err", if cancelled { "Sign-in cancelled" } else { "Sign-in didn’t complete" }, text);
        Some(target.to_string())
    } else {
        // Some errors arrive in the #fragment, which browsers don't send: bounce it into the query.
        respond(&mut s, "200 OK", "wait", "Finishing sign-in…", "");
        None
    }
}

fn respond(s: &mut TcpStream, status: &str, kind: &str, title: &str, text: &str) {
    let logo = include_str!("logo.b64").trim();
    // Same dark FLARE EDIT look as the app's congratulations screen and emails.
    let (eyebrow, chip, chip_class) = match kind {
        "ok" => ("FLARE EDIT for Windows", "Signing you in to the app", "ok"),
        "err" => ("FLARE EDIT for Windows", "Nothing was changed", "err"),
        _ => ("FLARE EDIT for Windows", "One moment", "ok"),
    };
    let fine = if kind == "wait" { "" } else { "You can close this tab." };
    let body = format!(
        r#"<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="color-scheme" content="dark"><title>{title} — FLARE EDIT</title>
<style>
*{{box-sizing:border-box}}
html,body{{margin:0;min-height:100%;color:#fff;font:15px/1.6 Inter,'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif;-webkit-font-smoothing:antialiased}}
body{{background:radial-gradient(60% 50% at 15% 0%,rgba(0,106,220,.28),transparent 70%),radial-gradient(55% 50% at 90% 100%,rgba(255,56,123,.22),transparent 70%),radial-gradient(70% 60% at 50% 40%,rgba(192,84,255,.18),transparent 70%),#07040d}}
main{{min-height:100vh;display:grid;place-items:center;padding:24px}}
.card{{position:relative;overflow:hidden;width:100%;max-width:460px;padding:42px 34px 30px;text-align:center;border-radius:24px;background:radial-gradient(90% 60% at 50% 0%,rgba(192,84,255,.22),transparent 70%),#161238;border:1px solid rgba(255,255,255,.09);box-shadow:0 30px 80px -30px rgba(0,0,0,.8),0 0 0 1px rgba(192,84,255,.12)}}
.card:before{{content:"";position:absolute;left:0;right:0;top:0;height:3px;background:linear-gradient(90deg,#006adc,#c054ff 61.5%,#ff387b)}}
img{{display:block;width:68px;height:68px;margin:0 auto 18px;border-radius:16px;filter:drop-shadow(0 10px 24px rgba(192,84,255,.45))}}
.eyebrow{{display:inline-block;margin-bottom:10px;font-size:11.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#ffb3d1}}
h1{{margin:0 0 10px;font-size:30px;line-height:1.15;font-weight:800;letter-spacing:-.01em;background:linear-gradient(90deg,#fff 0%,#e2c6ff 55%,#ffb3d1 100%);-webkit-background-clip:text;background-clip:text;color:transparent}}
p{{margin:0 auto;max-width:380px;color:#d4d0ec}}
.chip{{display:inline-flex;align-items:center;gap:9px;margin-top:22px;padding:8px 14px;border-radius:999px;font-size:13px;font-weight:600;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1)}}
.chip i{{width:8px;height:8px;border-radius:50%}}
.chip.ok i{{background:#c054ff;box-shadow:0 0 0 0 rgba(192,84,255,.7);animation:pulse 1.4s ease-out infinite}}
.chip.err i{{background:#ff387b}}
@keyframes pulse{{0%{{box-shadow:0 0 0 0 rgba(192,84,255,.7)}}100%{{box-shadow:0 0 0 10px rgba(192,84,255,0)}}}}
small{{display:block;margin-top:18px;font-size:12.5px;color:#9a94b8}}
p:empty,small:empty{{display:none}}
</style></head>
<body><main><div class="card"><img src="data:image/png;base64,{logo}" alt="FLARE EDIT"><span class="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{text}</p><span class="chip {chip_class}"><i></i>{chip}</span><small>{fine}</small></div></main>
<script>if(location.hash.length>1&&!location.search)location.replace('/auth-callback?'+location.hash.slice(1));</script></body></html>"#
    );
    let _ = write!(
        s,
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let _ = s.flush();
}
