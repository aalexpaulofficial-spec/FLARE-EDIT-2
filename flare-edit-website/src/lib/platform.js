/**
 * Web ⇄ Windows desktop differences, in one place. The website and the FLARE EDIT desktop app (Tauri,
 * see /desktop) run this same frontend; everything platform-specific goes through here.
 * Tauri modules are imported lazily, so the website never downloads them.
 */

export const WEB_ORIGIN = 'https://flareedit.com';

/** True inside the FLARE EDIT Windows app. */
export const isDesktop = () => typeof window !== 'undefined' && !!window.__TAURI_INTERNALS__;

/** Origin for links that leave the app (emails, browser tabs): the website when running on desktop. */
export const webOrigin = () => (isDesktop() ? WEB_ORIGIN : location.origin);

/** Base URL of the account / billing API. The desktop app always talks to the live website's API. */
export const apiBase = (configured) => (isDesktop() ? `${WEB_ORIGIN}/api` : configured);

/**
 * fetch for API calls. The desktop app uses the WebView2 (Chromium) network stack too — the same TLS,
 * proxy and certificate handling as the browser (works behind corporate HTTPS inspection) — and the
 * API allows the app's origin via CORS (api/_lib/http.js).
 */
export const apiFetch = (url, init) => fetch(url, init);

/** Open a URL in the user's default browser (desktop) or a new tab (web). */
export async function openExternal(url) {
  if (!isDesktop()) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  const { openUrl } = await import('@tauri-apps/plugin-opener');
  await openUrl(url);
}

/** Desktop: open a legal page (bundled, works offline) in its own window; web: a new tab. */
export async function openLegal(slug) {
  if (!isDesktop()) {
    window.open(`/legal/${slug}`, '_blank', 'noopener');
    return;
  }
  // The app opens it natively (same WebView2 settings as the main window — see open_legal in lib.rs).
  try {
    await (await import('@tauri-apps/api/core')).invoke('open_legal', { doc: slug });
    return;
  } catch (e) {
    console.warn('open_legal', e);
  }
  const { WebviewWindow, getAllWebviewWindows } = await import('@tauri-apps/api/webviewWindow');
  const url = `/legal.html?doc=${encodeURIComponent(slug)}`;
  for (const old of await getAllWebviewWindows()) if (old.label.startsWith('legal-')) old.close().catch(() => {});
  const w = new WebviewWindow(`legal-${Date.now()}`, { url, title: 'FLARE EDIT — Legal', width: 980, height: 760, minWidth: 420, minHeight: 400, center: true, backgroundColor: '#141414' });
  w.once('tauri://error', (e) => console.error('legal window', e));
}

/** Desktop: links to other sites (and target=_blank links) open in the default browser, not the app window. */
export function installDesktopLinks() {
  if (!isDesktop()) return;
  document.addEventListener(
    'click',
    (e) => {
      const a = e.target.closest?.('a[href]');
      if (!a || e.defaultPrevented) return;
      let u;
      try {
        u = new URL(a.getAttribute('href'), location.href);
      } catch {
        return;
      }
      if (!/^(https?|mailto):$/.test(u.protocol)) return; // blob:/data: (exports) stay in the app
      if (u.origin === location.origin) return;
      e.preventDefault();
      openExternal(u.href);
    },
    true,
  );
}

/**
 * Desktop sign-in callback. Google blocks sign-in inside embedded app windows, and email-confirmation
 * links open in the browser — so both finish in the default browser, and Supabase sends that browser to
 * a one-time loopback listener in the app (http://127.0.0.1:<port>/auth-callback, RFC 8252; see
 * desktop/src-tauri/src/auth.rs). The app exchanges the code with its PKCE verifier, which never
 * leaves the app, so the code alone is useless to anyone else.
 */
export async function desktopAuthRedirect() {
  const { invoke } = await import('@tauri-apps/api/core');
  const port = await invoke('auth_listen');
  return `http://127.0.0.1:${port}/auth-callback`;
}

export async function cancelDesktopAuth() {
  if (!isDesktop()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('auth_cancel').catch(() => {});
}

/**
 * Desktop: finish sign-ins that come back from the browser. `onResult({ ok })` after a session was
 * created, `onResult({ error, cancelled })` when the user cancelled or Supabase refused.
 */
export async function listenForAuthCallback(onResult) {
  if (!isDesktop()) return;
  const [{ invoke }, { listen }] = await Promise.all([import('@tauri-apps/api/core'), import('@tauri-apps/api/event')]);
  let busy = false;
  const handle = async (raw) => {
    if (!raw || busy) return;
    let u;
    try {
      u = new URL(raw);
    } catch {
      return;
    }
    const q = new URLSearchParams(u.search);
    const err = q.get('error_description') || q.get('error');
    if (err) {
      const cancelled = q.get('error') === 'access_denied' || /cancel|denied/i.test(err);
      return onResult?.({ error: cancelled ? 'Google sign-in was cancelled.' : err.replace(/\+/g, ' '), cancelled });
    }
    const code = q.get('code');
    if (!code) return;
    busy = true;
    const { supabase } = await import('./supabase.js');
    const flowId = q.get('sb_flow_id'); // present when supabase-js tags PKCE flows
    const { error } = await supabase().auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    busy = false;
    onResult?.(error ? { error: /verifier|flow state|expired|invalid/i.test(error.message) ? 'That sign-in link has expired or was opened from another device. Please sign in again.' : error.message } : { ok: true });
  };
  await listen('auth-callback', (e) => {
    invoke('auth_take').catch(() => {}); // handled here — don't replay it on the next page
    handle(e.payload);
  });
  handle(await invoke('auth_take').catch(() => null)); // arrived while this page was loading
}
