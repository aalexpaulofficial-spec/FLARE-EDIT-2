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
 * "Update later" lasts until the app is closed: every launch asks again until the update is installed.
 * A download or install that fails leaves the current version untouched; the next prompt says so.
 *
 * Projects, sign-in, settings and subscriptions live in the WebView2 profile / the account, which
 * neither kind of update touches.
 */
import './updates.css';

const LATER_KEY = 'flare.update.later'; // sessionStorage: lives as long as the app window
const FAILED_KEY = 'flare.app.failed'; // the last app update that didn't install
const APP_SEEN_KEY = 'flare.app.version';
const RECHECK_MS = 30 * 60 * 1000; // also while someone is editing
const FOCUS_RECHECK_MS = 10 * 60 * 1000; // coming back to the window after a while checks again
let lastCheck = 0;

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
  return check({ timeout: 30000 });
}

/**
 * Download, verify (minisign, inside the updater plugin — a bad signature is rejected before
 * anything runs) and install an app update, then restart. onProgress(fraction, bytes, total).
 */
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
        onProgress(total ? Math.min(0.99, got / total) : 0, got, total);
      } else if (ev.event === 'Finished') onProgress(1, got, total);
    });
  } catch (e) {
    localStorage.removeItem('flare.app.installing');
    localStorage.setItem(FAILED_KEY, JSON.stringify({ version: update.version, at: Date.now() }));
    await note('app', update.version, 'failed', String(e?.message || e));
    throw e;
  }
  // On Windows the installer closes the app itself; relaunch covers the other cases.
  const { relaunch } = await import('@tauri-apps/plugin-process');
  await relaunch();
}

/**
 * Download + verify an app update in the background (the signature is checked inside download()),
 * so the card can offer "Restart & update" straight away. Resolves true when the bytes are ready.
 */
let bgDownload = null; // version being downloaded quietly
export async function downloadAppQuietly(update) {
  bgDownload = update.version;
  await note('app', update.version, 'downloading', `background, from ${update.currentVersion || ''}`);
  try {
    await update.download();
    await note('app', update.version, 'downloaded', 'verified, waiting for restart');
    return true;
  } catch (e) {
    await note('app', update.version, 'failed', `background download: ${String(e?.message || e)}`);
    return false;
  } finally {
    bgDownload = null;
  }
}

/** Install an update that was already downloaded and verified, then restart. */
export async function installDownloaded(update) {
  localStorage.setItem('flare.app.installing', JSON.stringify({ version: update.version, at: Date.now() }));
  try {
    await update.install();
  } catch (e) {
    localStorage.removeItem('flare.app.installing');
    localStorage.setItem(FAILED_KEY, JSON.stringify({ version: update.version, at: Date.now() }));
    await note('app', update.version, 'failed', String(e?.message || e));
    throw e;
  }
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
  await recordAppVersion();
  runChecks();
  setInterval(runChecks, RECHECK_MS);
  const again = () => document.visibilityState === 'visible' && Date.now() - lastCheck > FOCUS_RECHECK_MS && runChecks();
  window.addEventListener('focus', again);
  document.addEventListener('visibilitychange', again);
}

/** True while the editor is exporting or running an AI job — an update card then waits until it ends. */
async function editorBusy() {
  if (!location.pathname.endsWith('editor.html')) return false;
  try {
    const [{ getUI }, { engine }] = await Promise.all([import('../editor/store.js'), import('../editor/engine/engine.js')]);
    return !!(getUI().busy || engine.exportState || engine.offline);
  } catch {
    return false;
  }
}
/** Show a card once the editor isn't in the middle of an export / AI job. */
async function whenIdle(show) {
  while (await editorBusy()) await new Promise((r) => setTimeout(r, 15000));
  show();
}

async function recordAppVersion() {
  try {
    const v = await (await import('@tauri-apps/api/app')).getVersion();
    const seen = localStorage.getItem(APP_SEEN_KEY);
    const pending = JSON.parse(localStorage.getItem('flare.app.installing') || 'null');
    if (seen && seen !== v) {
      await note('app', v, 'installed', `from ${seen}`);
      localStorage.removeItem(FAILED_KEY);
    } else if (pending && pending.version !== v) {
      // Downloaded, but the installer never finished (closed, cancelled, power loss): still on v.
      localStorage.setItem(FAILED_KEY, JSON.stringify({ version: pending.version, at: Date.now() }));
      await note('app', pending.version, 'failed', 'The installer did not complete — still on ' + v);
    }
    localStorage.removeItem('flare.app.installing');
    localStorage.setItem(APP_SEEN_KEY, v);
  } catch {
    /* not critical */
  }
}

async function runChecks() {
  lastCheck = Date.now();
  if (document.getElementById('fe-update') || bgDownload) return; // a card is up / a download is running
  // 1) App (native) update first — it includes the newest editor too.
  let update = null;
  try {
    update = await checkApp();
  } catch (e) {
    console.warn('[updates] app check failed:', e); // offline / server down: try again later
  }
  if (update) {
    if (laterActive(update.version)) return;
    // Download it automatically in the background; the card then only needs a restart.
    // If that download fails, the card falls back to "Update now" (download on click).
    const ready = await downloadAppQuietly(update);
    return whenIdle(() => promptApp(update, { ready }));
  }
  // 2) Editor update: download + verify quietly, then offer a reload.
  try {
    const r = await checkEditor(true);
    if (r?.installed) whenIdle(() => promptReload(r));
  } catch (e) {
    console.warn('[updates] editor update failed:', e);
  }
}

const laterActive = (version) => sessionStorage.getItem(LATER_KEY) === version;

function card(html) {
  document.getElementById('fe-update')?.remove();
  const box = document.createElement('div');
  box.id = 'fe-update';
  box.className = 'fe-update fe-upd';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-labelledby', 'fe-upd-title');
  box.innerHTML = html;
  document.body.appendChild(box);
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('is-in')));
  return box;
}

/** Release notes → list items (one per line, or one per sentence for a single paragraph). */
export function noteItems(text) {
  const t = String(text || '').trim();
  if (!t) return [];
  let items = t
    .split(/\r?\n+/)
    .map((x) => x.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean);
  if (items.length === 1) {
    const body = items[0].replace(/^FLARE EDIT \d+(?:\.\d+)+\s*[:—-]\s*/i, '');
    items = body
      .split(/(?<=[.!])\s+(?=[A-Z])|;\s+/)
      .map((x) => x.trim())
      .filter(Boolean);
  }
  return items.slice(0, 6);
}

const LOGO = '<img class="fe-upd__logo" src="/brand/flare-edit-icon-64.png" alt="" width="40" height="40">';
const SHIELD =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8 2.8 3.8v3.7c0 3.2 2.2 5.6 5.2 6.7 3-1.1 5.2-3.5 5.2-6.7V3.8z"/><path d="m5.7 8 1.6 1.6 3-3.2"/></svg>';
const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
const notesHtml = (items, fallback) =>
  `<div class="fe-upd__notes"><span>What’s new</span>${items.length ? `<ul>${items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p>${fallback}</p>`}</div>`;

export function promptApp(update, { ready = false } = {}) {
  if (laterActive(update.version)) return;
  let failed = null;
  try {
    failed = JSON.parse(localStorage.getItem(FAILED_KEY) || 'null');
  } catch {
    /* none */
  }
  const current = update.currentVersion || '';
  const box = card(`
    <div class="fe-upd__head">${LOGO}
      <div><span class="fe-upd__kicker">${ready ? 'Update downloaded · ready to install' : 'Update available'}</span>
      <b class="fe-update__title" id="fe-upd-title">FLARE EDIT ${esc(update.version)}</b></div>
    </div>
    <div class="fe-upd__ver">${current ? `<span>Installed ${esc(current)}</span><i aria-hidden="true">→</i>` : ''}<span class="is-new">New ${esc(update.version)}</span></div>
    ${failed?.version === update.version ? '<p class="fe-upd__warn">The last update attempt didn’t finish. Nothing was changed — you can safely try again.</p>' : ''}
    ${notesHtml(noteItems(update.body), 'The latest tools, improvements and fixes.')}
    <p class="fe-update__text">${ready ? 'Already downloaded in the background — it installs in a few seconds. ' : ''}${editing() ? 'Your open project is saved first and reopens after the update. ' : ''}Your projects, account, subscription and settings stay exactly as they are.</p>
    <div class="fe-upd__prog" hidden><div class="fe-update__bar"><i></i></div><small>Preparing…</small></div>
    <p class="fe-upd__safe">${SHIELD} Signed by FLAMESONE and ${ready ? 'already verified' : 'verified before it installs'}</p>
    <div class="fe-update__row">
      <button type="button" class="fe-update__later">Update later</button>
      <button type="button" class="fe-update__now">${ready ? 'Restart &amp; update' : 'Update now'}</button>
    </div>`);
  const now = box.querySelector('.fe-update__now');
  const later = box.querySelector('.fe-update__later');
  const prog = box.querySelector('.fe-upd__prog');
  const fill = prog.querySelector('i');
  const status = prog.querySelector('small');
  const text = box.querySelector('.fe-update__text');
  later.onclick = () => {
    sessionStorage.setItem(LATER_KEY, update.version); // asks again the next time FLARE EDIT opens
    box.remove();
  };
  now.onclick = async () => {
    now.disabled = later.disabled = true;
    box.classList.remove('is-error');
    if (ready) {
      // Downloaded and verified already: save, install, restart.
      now.textContent = 'Installing…';
      prog.hidden = false;
      fill.style.width = '100%';
      status.textContent = 'Installing — FLARE EDIT restarts by itself.';
      try {
        await saveFirst();
        await installDownloaded(update);
        return;
      } catch {
        ready = false; // fall back to a fresh download below
      }
    }
    now.textContent = 'Downloading…';
    prog.hidden = false;
    fill.style.width = '0';
    try {
      await saveFirst();
      await installApp(update, (f, got, total) => {
        fill.style.width = `${f * 100}%`;
        if (f >= 1) {
          status.textContent = 'Verified — installing. FLARE EDIT restarts by itself.';
          now.textContent = 'Installing…';
        } else status.textContent = total ? `${Math.round(f * 100)}% · ${mb(got)} of ${mb(total)}` : `${mb(got)} downloaded`;
      });
    } catch (e) {
      box.classList.add('is-error');
      text.textContent = `The update couldn’t be installed: ${friendly(e)}. Nothing was changed — FLARE EDIT keeps working on ${current || 'this version'}.`;
      now.textContent = 'Try again';
      now.disabled = later.disabled = false;
      prog.hidden = true;
      fill.style.width = '0';
    }
  };
}

/** A readable reason for a failed update. */
export function friendly(e) {
  const m = String(e?.message || e || '');
  if (/signature|minisign|verif/i.test(m)) return 'the download failed its security check';
  if (/network|connect|dns|timed? ?out|offline|request|error sending|status code/i.test(m)) return 'no connection to the update server';
  if (/space|disk/i.test(m)) return 'not enough free disk space';
  return m.slice(0, 140) || 'unknown error';
}

export function promptReload(r) {
  const box = card(`
    <div class="fe-upd__head">${LOGO}
      <div><span class="fe-upd__kicker">New features ready</span>
      <b class="fe-update__title" id="fe-upd-title">FLARE EDIT has been updated</b></div>
    </div>
    ${notesHtml(noteItems(r.notes), 'The latest tools and fixes are downloaded and verified.')}
    <p class="fe-update__text">Reload to start using them — your project is saved first.</p>
    <p class="fe-upd__safe">${SHIELD} Signed by FLAMESONE and verified</p>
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

const editing = () => location.pathname.endsWith('editor.html') && new URLSearchParams(location.search).has('project');

/**
 * Save the open project before an update restarts or reloads the editor, and remember it so the app
 * reopens it after an app update.
 */
async function saveFirst() {
  if (!location.pathname.endsWith('editor.html')) return;
  try {
    const p = await import('../editor/projects.js');
    await p.flush();
    await (await import('./resume.js')).rememberProject(p.currentProjectId());
  } catch {
    /* nothing open */
  }
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
