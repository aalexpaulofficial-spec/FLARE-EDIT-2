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
 * Desktop Google sign-in: Google blocks sign-in inside embedded web views, so the app opens the
 * system browser and Supabase sends the browser back to flareedit://auth-callback?code=… — the
 * installed app receives that link and finishes the sign-in here (PKCE: the verifier never left the app).
 */
export const DESKTOP_AUTH_CALLBACK = 'flareedit://auth-callback';

export async function listenForAuthCallback(onSignedIn) {
  if (!isDesktop()) return;
  const { onOpenUrl, getCurrent } = await import('@tauri-apps/plugin-deep-link');
  const handle = async (urls) => {
    for (const raw of urls || []) {
      let u;
      try {
        u = new URL(raw);
      } catch {
        continue;
      }
      if (u.protocol !== 'flareedit:' || !`${u.host}${u.pathname}`.includes('auth-callback')) continue;
      const code = u.searchParams.get('code');
      if (!code) continue;
      const { supabase } = await import('./supabase.js');
      const { error } = await supabase().auth.exchangeCodeForSession(code);
      onSignedIn?.(error || null);
    }
  };
  handle(await getCurrent().catch(() => null));
  await onOpenUrl(handle);
}
