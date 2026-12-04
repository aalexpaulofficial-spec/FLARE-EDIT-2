/**
 * FLARE EDIT for Windows — first-launch privacy & terms notice.
 *
 * Shown once after the startup splash on the first launch, and again only when the legal documents
 * change (LEGAL_VERSION in src/legal/docs.js). Explains in plain words how the app handles files,
 * projects, sign-in, payments and optional cloud services, links the full documents (opened in their
 * own window, offline too), and records which version was accepted and when — on this device, in
 * localStorage "flare.legal". Accepting the installer's EULA is not treated as consent to anything
 * optional; FLARE EDIT has no analytics or optional data collection to opt into.
 */
import { LEGAL_VERSION, UPDATED } from '../legal/docs.js';
import { openLegal } from '../lib/platform.js';

const KEY = 'flare.legal';

export function acceptedRecord() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}

export const needsConsent = () => acceptedRecord()?.version !== LEGAL_VERSION;

const POINTS = [
  ['Your files stay on this computer', 'Footage, images and audio you import are read and processed locally. FLARE EDIT does not upload them. Exports are saved on this computer.'],
  ['Projects', 'Your current project is kept by the app while it is open. Projects are not stored in the cloud.'],
  ['Account & sign-in', 'Your FLARE EDIT account (name, email, plan) is managed with Supabase. “Continue with Google” signs you in through Google in your browser.'],
  ['Payments', 'Plans are paid on flareedit.com through Razorpay in your browser. FLAMESONE never sees your card or UPI details. Plans do not renew automatically.'],
  ['Optional cloud services', 'Only if you use FLARE AI cloud generation (ULTRA) is your prompt and the media you choose sent to our AI provider. The app also checks flareedit.com for signed updates.'],
  ['No tracking', 'FLARE EDIT has no analytics, advertising or usage tracking, so there is nothing optional to switch on or off.'],
];

/** Resolve once the user has accepted the current documents (immediately if already accepted). */
export function ensureConsent() {
  if (!needsConsent()) return Promise.resolve(acceptedRecord());
  return new Promise((resolve) => {
    const host = document.createElement('div');
    host.className = 'fe-consent';
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-modal', 'true');
    host.setAttribute('aria-labelledby', 'fe-consent-title');
    const previous = acceptedRecord();
    host.innerHTML = `
      <div class="fe-consent__box">
        <p class="fe-consent__kicker">FLARE EDIT by FLAMESONE</p>
        <h1 id="fe-consent-title">${previous ? 'Our terms have been updated' : 'Before you start'}</h1>
        <p class="fe-consent__lead">How FLARE EDIT handles your work and your data — in short. Documents last updated ${UPDATED}.</p>
        <ul class="fe-consent__list">${POINTS.map(([h, t]) => `<li><b>${h}</b><span>${t}</span></li>`).join('')}</ul>
        <p class="fe-consent__links">Read the full
          <a href="#" data-doc="privacy">Privacy Policy</a>,
          <a href="#" data-doc="terms">Terms &amp; Conditions</a> and
          <a href="#" data-doc="eula">License Agreement</a>.
        </p>
        <label class="fe-consent__check"><input type="checkbox" /> <span>I have read the Privacy Policy and agree to the Terms &amp; Conditions and License Agreement.</span></label>
        <div class="fe-consent__actions">
          <button type="button" class="fe-consent__quit">Quit FLARE EDIT</button>
          <button type="button" class="fe-consent__ok" disabled>Continue</button>
        </div>
      </div>`;
    const box = host.querySelector('input');
    const ok = host.querySelector('.fe-consent__ok');
    host.querySelectorAll('[data-doc]').forEach((a) =>
      a.addEventListener('click', (e) => {
        e.preventDefault();
        openLegal(a.dataset.doc);
      }),
    );
    box.addEventListener('change', () => (ok.disabled = !box.checked));
    host.querySelector('.fe-consent__quit').addEventListener('click', async () => {
      const { exit } = await import('@tauri-apps/plugin-process');
      exit(0);
    });
    ok.addEventListener('click', async () => {
      if (!box.checked) return;
      let app = null;
      try {
        app = await (await import('@tauri-apps/api/app')).getVersion();
      } catch {
        /* recorded without it */
      }
      const record = { version: LEGAL_VERSION, documents: ['terms', 'privacy', 'eula'], acceptedAt: new Date().toISOString(), app };
      localStorage.setItem(KEY, JSON.stringify(record));
      host.remove();
      resolve(record);
    });
    document.body.appendChild(host);
    requestAnimationFrame(() => host.classList.add('is-in'));
  });
}
