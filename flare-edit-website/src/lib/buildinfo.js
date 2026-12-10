/**
 * Which editor build is running, and whether the website has a newer one.
 * __FE_BUILD__ is set by vite.config.js; /version.json is published with every deploy (never cached).
 * Builds look like "20261206.142233-2871118" — later builds always sort greater.
 */
/* global __FE_BUILD__ */
export const BUILD = typeof __FE_BUILD__ !== 'undefined' ? __FE_BUILD__ : { build: 'dev', time: null, shellApi: 1 };

export const isNewerBuild = (a, b) => !!a && !!b && a !== 'dev' && b !== 'dev' && a.split('-')[0] > b.split('-')[0];

/** "6 Dec 2026, 14:22" for a build id or ISO time. */
export function buildDate(info) {
  const t = info?.time ? new Date(info.time) : null;
  if (!t || Number.isNaN(+t)) return '';
  return t.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** The build the website is serving right now (null when offline). */
export async function latestWebBuild(origin = '') {
  try {
    const r = await fetch(`${origin}/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

/**
 * Website: after a deploy, a tab that was already open may ask for code chunks that no longer exist.
 * Reload it once to the latest version instead of failing (beforeReload saves the open project).
 */
export function reloadOnStaleChunks(beforeReload) {
  window.addEventListener('vite:preloadError', (ev) => {
    const key = 'fe.staleReload';
    if (Date.now() - (+sessionStorage.getItem(key) || 0) < 60000) return; // never loop
    ev.preventDefault();
    sessionStorage.setItem(key, String(Date.now()));
    Promise.resolve()
      .then(() => beforeReload?.())
      .catch(() => {})
      .finally(() => location.reload());
  });
}
