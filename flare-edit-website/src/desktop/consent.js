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
import './consent.css';

const KEY = 'flare.legal';

export function acceptedRecord() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}

export const needsConsent = () => acceptedRecord()?.version !== LEGAL_VERSION;

const ICON = {
  files: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h3.2l2 2h5.8A2.5 2.5 0 0 1 20 9.5v7a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><path d="M12 11v5m-2.2-2.2L12 16l2.2-2.2"/>',
  projects: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 9h16M9 9v11"/>',
  account: '<circle cx="12" cy="9" r="3.5"/><path d="M5 19.5c1.4-3 4-4.5 7-4.5s5.6 1.5 7 4.5"/>',
  payments: '<rect x="3.5" y="6" width="17" height="12" rx="2.5"/><path d="M3.5 10h17M7 14.5h3"/>',
  cloud: '<path d="M7.5 18a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17.6 9.2 4.4 4.4 0 0 1 17 18z"/>',
  shield: '<path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  doc: '<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M9.5 12h6M9.5 15.5h6"/>',
};
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

const POINTS = [
  ['files', 'Your files stay on this computer', 'Footage, images and audio you import are read and processed locally. FLARE EDIT does not upload them. Exports are saved on this computer.'],
  ['projects', 'Projects', 'Projects are saved on this computer in the app. They are not stored in the cloud.'],
  ['account', 'Account & sign-in', 'Your FLARE EDIT account (name, email, plan) is managed with Supabase. “Continue with Google” signs you in through Google in your browser.'],
  ['payments', 'Payments', 'Plans are paid on flareedit.com through Razorpay in your browser. FLAMESONE never sees your card or UPI details. Plans do not renew automatically.'],
  ['cloud', 'Optional cloud services', 'Only if you use FLARE AI cloud generation (ULTRA) is your prompt and the media you choose sent to our AI provider. The app also checks flareedit.com for signed updates.'],
  ['shield', 'No tracking', 'FLARE EDIT has no analytics, advertising or usage tracking, so there is nothing optional to switch on or off.'],
];
const DOCS = [
  ['privacy', 'Privacy Policy'],
  ['terms', 'Terms & Conditions'],
  ['eula', 'License Agreement'],
];

/** Resolve once the user has accepted the current documents (immediately if already accepted). */
export function ensureConsent() {
  if (!needsConsent()) return Promise.resolve(acceptedRecord());
  return new Promise((resolve) => {
    const host = document.createElement('div');
    host.className = 'fe-consent fe-c2';
    host.setAttribute('role', 'dialog');
    host.setAttribute('aria-modal', 'true');
    host.setAttribute('aria-labelledby', 'fe-consent-title');
    const previous = acceptedRecord();
    host.innerHTML = `
      <div class="fe-consent__box">
        <header class="fe-consent__head">
          <img src="/brand/flare-edit-icon-64.png" alt="" width="44" height="44" />
          <div>
            <p class="fe-consent__kicker">FLARE EDIT by FLAMESONE</p>
            <h1 id="fe-consent-title">${previous ? 'Our terms have been updated' : 'Before you start'}</h1>
          </div>
        </header>
        <div class="fe-consent__body">
          <p class="fe-consent__lead">How FLARE EDIT handles your work and your data, in short. Documents last updated ${UPDATED}.</p>
          <ul class="fe-consent__list">${POINTS.map(([i, h, t]) => `<li><span class="fe-consent__ico">${svg(ICON[i])}</span><div><b>${h}</b><span>${t}</span></div></li>`).join('')}</ul>
          <p class="fe-consent__docs-h">Read the full documents</p>
          <div class="fe-consent__docs">${DOCS.map(([d, t]) => `<button type="button" data-doc="${d}">${svg(ICON.doc)}<span>${t}</span><i aria-hidden="true">↗</i></button>`).join('')}</div>
        </div>
        <footer class="fe-consent__foot">
          <label class="fe-consent__check"><input type="checkbox" /><span class="fe-consent__box-ui" aria-hidden="true"></span><span>I have read the Privacy Policy and agree to the Terms &amp; Conditions and License Agreement.</span></label>
          <div class="fe-consent__actions">
            <button type="button" class="fe-consent__quit">Quit FLARE EDIT</button>
            <button type="button" class="fe-consent__ok" disabled><span>Continue</span><span class="fe-c2-dot" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11 11 5M6 5h5v5"/></svg></span></button>
          </div>
        </footer>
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
