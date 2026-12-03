/**
 * Windows app updates. The updater (tauri-plugin-updater) reads https://flareedit.com/desktop/latest.json,
 * downloads the new installer and verifies its minisign signature against the public key built into
 * the app before running it — an unsigned or tampered update is rejected. Projects, sign-in and
 * settings live in the app's WebView2 profile (%LOCALAPPDATA%\com.flamesone.flareedit), which an
 * update doesn't touch.
 */

const LATER_KEY = 'flare.update.later';
const LATER_MS = 24 * 60 * 60 * 1000; // "Update later" → ask again after a day (or on the next version)

export async function checkForUpdates() {
  let update;
  try {
    const { check } = await import('@tauri-apps/plugin-updater');
    update = await check();
  } catch (e) {
    console.warn('[updates] check failed:', e);
    return;
  }
  if (!update) return;
  try {
    const later = JSON.parse(localStorage.getItem(LATER_KEY) || 'null');
    if (later && later.version === update.version && Date.now() - later.at < LATER_MS) return;
  } catch {
    /* ignore */
  }
  prompt(update);
}

function prompt(update) {
  if (document.getElementById('fe-update')) return;
  const box = document.createElement('div');
  box.id = 'fe-update';
  box.className = 'fe-update';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'FLARE EDIT update');
  const notes = String(update.body || '').trim();
  box.innerHTML = `
    <b class="fe-update__title">FLARE EDIT ${esc(update.version)} is available</b>
    <p class="fe-update__text">${notes ? esc(notes) : 'A new version with the latest tools and fixes is ready.'} Your projects, account and settings stay as they are.</p>
    <div class="fe-update__bar" hidden><i></i></div>
    <div class="fe-update__row">
      <button type="button" class="fe-update__later">Update later</button>
      <button type="button" class="fe-update__now">Update now</button>
    </div>`;
  document.body.appendChild(box);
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
    let total = 0;
    let got = 0;
    try {
      await update.downloadAndInstall((ev) => {
        if (ev.event === 'Started') total = ev.data.contentLength || 0;
        else if (ev.event === 'Progress') {
          got += ev.data.chunkLength;
          if (total) bar.firstElementChild.style.width = `${Math.min(100, (got / total) * 100)}%`;
        } else if (ev.event === 'Finished') now.textContent = 'Installing…';
      });
      // On Windows the installer closes the app itself; relaunch covers the other cases.
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch (e) {
      text.textContent = `The update couldn’t be installed: ${e?.message || e}. FLARE EDIT keeps working on this version — try again later.`;
      now.textContent = 'Try again';
      now.disabled = later.disabled = false;
      bar.hidden = true;
    }
  };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
