/**
 * FLARE EDIT for Windows — updates.
 *
 * Two channels, both verified against the minisign public key compiled into the app:
 *  1. App updates (tauri-plugin-updater): https://flareedit.com/desktop/latest.json → signed installer.
 *     Needed for native changes and major releases. Update now / Update later.
 *  2. Editor updates (src-tauri/src/editor_update.rs): https://flareedit.com/desktop/editor/manifest.json
 *     → only the changed editor files, each checked against the signed manifest. New transitions,
 *     titles, effects, filters, split screens, AI tools and fixes arrive without reinstalling.
 *     A new editor build that doesn't start is rolled back automatically.
 *
 * Projects, sign-in, settings and subscriptions live in the WebView2 profile / the account, which
 * neither kind of update touches.
 */

const LATER_KEY = 'flare.update.later';
const LATER_MS = 24 * 60 * 60 * 1000; // "Update later" → ask again after a day (or on the next version)
const APP_SEEN_KEY = 'flare.app.version';
const RECHECK_MS = 6 * 60 * 60 * 1000;

const invoke = async (cmd, args) => (await import('@tauri-apps/api/core')).invoke(cmd, args);
const note = (kind, build, result, detail = '') => invoke('editor_update_note', { kind, build, result, detail }).catch(() => {});

/* ------------------------------------------------------------------ */
/* Status for Settings › About & Updates                              */
/* ------------------------------------------------------------------ */
export async function updateStatus() {
  return invoke('editor_update_status');
}

/** Ask the app-update server. Resolves to the update object or null. */
export async function checkApp() {
  const { check } = await import('@tauri-apps/plugin-updater');
  return check();
}

/** Download, verify and install an app update, then restart. onProgress(0..1). */
export async function installApp(update, onProgress = () => {}) {
  let total = 0;
  let got = 0;
  localStorage.setItem('flare.app.installing', JSON.stringify({ version: update.version, at: Date.now() }));
  await note('app', update.version, 'downloading', `from ${update.currentVersion || ''}`);
  try {
    await update.downloadAndInstall((ev) => {
      if (ev.event === 'Started') total = ev.data.contentLength || 0;
      else if (ev.event === 'Progress') {
        got += ev.data.chunkLength;
        if (total) onProgress(Math.min(1, got / total));
      } else if (ev.event === 'Finished') onProgress(1);
    });
  } catch (e) {
    localStorage.removeItem('flare.app.installing');
    await note('app', update.version, 'failed', String(e?.message || e));
    throw e;
  }
  // On Windows the installer closes the app itself; relaunch covers the other cases.
  const { relaunch } = await import('@tauri-apps/plugin-process');
  await relaunch();
}

/** Look for (and, with apply, install) a newer compatible editor build. */
export async function checkEditor(apply = false) {
  return invoke('editor_update_check', { apply });
}
export async function rollbackEditor() {
  return invoke('editor_update_rollback');
}

/* ------------------------------------------------------------------ */
/* Start-up                                                           */
/* ------------------------------------------------------------------ */
let started = false;
export async function checkForUpdates() {
  if (started) return;
  started = true;
  // The editor loaded: confirm the active editor build (stops the automatic rollback).
  invoke('editor_update_ready').catch(() => {});
  recordAppVersion();
  runChecks();
  setInterval(runChecks, RECHECK_MS);
}

async function recordAppVersion() {
  try {
    const v = await (await import('@tauri-apps/api/app')).getVersion();
    const seen = localStorage.getItem(APP_SEEN_KEY);
    const pending = JSON.parse(localStorage.getItem('flare.app.installing') || 'null');
    if (seen && seen !== v) await note('app', v, 'installed', `from ${seen}`);
    else if (pending && pending.version !== v) await note('app', pending.version, 'failed', 'The installer did not complete — still on ' + v);
    localStorage.removeItem('flare.app.installing');
    localStorage.setItem(APP_SEEN_KEY, v);
  } catch {
    /* not critical */
  }
}

async function runChecks() {
  // 1) App (native) update first — it includes the newest editor too.
  let update = null;
  try {
    update = await checkApp();
  } catch (e) {
    console.warn('[updates] app check failed:', e);
  }
  if (update) return promptApp(update);
  // 2) Editor update: download + verify quietly, then offer a reload.
  try {
    const r = await checkEditor(true);
    if (r?.installed) promptReload(r);
  } catch (e) {
    console.warn('[updates] editor update failed:', e);
  }
}

function laterActive(version) {
  try {
    const later = JSON.parse(localStorage.getItem(LATER_KEY) || 'null');
    return later && later.version === version && Date.now() - later.at < LATER_MS;
  } catch {
    return false;
  }
}

function card(html) {
  document.getElementById('fe-update')?.remove();
  const box = document.createElement('div');
  box.id = 'fe-update';
  box.className = 'fe-update';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'FLARE EDIT update');
  box.innerHTML = html;
  document.body.appendChild(box);
  return box;
}

function promptApp(update) {
  if (laterActive(update.version)) return;
  const notes = String(update.body || '').trim();
  const box = card(`
    <b class="fe-update__title">FLARE EDIT ${esc(update.version)} is available</b>
    <p class="fe-update__text">${notes ? esc(notes) : 'A new version with the latest tools and fixes is ready.'} Your projects, account and settings stay as they are.</p>
    <div class="fe-update__bar" hidden><i></i></div>
    <div class="fe-update__row">
      <button type="button" class="fe-update__later">Update later</button>
      <button type="button" class="fe-update__now">Update now</button>
    </div>`);
  const now = box.querySelector('.fe-update__now');
  const later = box.querySelector('.fe-update__later');
  const bar = box.querySelector('.fe-update__bar');
  const text = box.querySelector('.fe-update__text');
  later.onclick = () => {
    localStorage.setItem(LATER_KEY, JSON.stringify({ version: update.version, at: Date.now() }));
    box.remove();
  };
  now.onclick = async () => {
    now.disabled = later.disabled = true;
    now.textContent = 'Downloading…';
    bar.hidden = false;
    try {
      await saveFirst();
      await installApp(update, (f) => {
        bar.firstElementChild.style.width = `${f * 100}%`;
        if (f >= 1) now.textContent = 'Installing…';
      });
    } catch (e) {
      text.textContent = `The update couldn’t be installed: ${e?.message || e}. FLARE EDIT keeps working on this version — try again.`;
      now.textContent = 'Try again';
      now.disabled = later.disabled = false;
      bar.hidden = true;
    }
  };
}

function promptReload(r) {
  const box = card(`
    <b class="fe-update__title">FLARE EDIT has new features</b>
    <p class="fe-update__text">${r.notes ? esc(r.notes) : 'The latest tools and fixes are downloaded and verified.'} Reload to start using them — your project is saved first.</p>
    <div class="fe-update__row">
      <button type="button" class="fe-update__later">Later</button>
      <button type="button" class="fe-update__now">Reload now</button>
    </div>`);
  box.querySelector('.fe-update__later').onclick = () => box.remove();
  box.querySelector('.fe-update__now').onclick = async () => {
    await saveFirst();
    location.reload();
  };
}

/** Save the open project before an update restarts or reloads the editor. */
async function saveFirst() {
  try {
    if (location.pathname.endsWith('editor.html')) await (await import('../editor/projects.js')).flush();
  } catch {
    /* nothing open */
  }
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
