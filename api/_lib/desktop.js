import { siteUrl } from './http.js';

/** The newest Windows installer — the same file the in-app updater uses (public/desktop/latest.json). */
export async function latestInstallerUrl() {
  try {
    const r = await fetch(`${siteUrl()}/desktop/latest.json`, { cache: 'no-store' });
    const j = await r.json();
    return j?.platforms?.['windows-x86_64']?.url || null;
  } catch {
    return null;
  }
}
