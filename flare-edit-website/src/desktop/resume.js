/**
 * Reopen the project someone was editing after an app update restarts FLARE EDIT.
 *
 * Saved just before the installer takes over, in the app's data folder (auth_store.rs — written and
 * flushed before the call returns, unlike localStorage), and used once on the next launch if it is recent.
 */
const KEY = 'flare.resume';
const MAX_AGE = 30 * 60 * 1000;
const call = async (cmd, args) => (await import('@tauri-apps/api/core')).invoke(cmd, args);

export async function rememberProject(id) {
  if (!id) return;
  const value = JSON.stringify({ id, at: Date.now() });
  try {
    localStorage.setItem(KEY, value);
  } catch {
    /* storage full */
  }
  await call('auth_store_set', { key: KEY, value }).catch(() => {});
}

/** The project to reopen after an update (once), or null. */
export async function takeResumeProject() {
  let raw = null;
  try {
    raw = (await call('auth_store_get', { key: KEY }).catch(() => null)) ?? localStorage.getItem(KEY);
  } catch {
    /* none */
  }
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* none */
  }
  await call('auth_store_remove', { key: KEY }).catch(() => {});
  try {
    const r = JSON.parse(raw || 'null');
    return r && /^[\w-]{1,80}$/.test(r.id) && Date.now() - r.at < MAX_AGE ? r.id : null;
  } catch {
    return null;
  }
}
