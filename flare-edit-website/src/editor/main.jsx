import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { verifiedSession, watchAuth, getAccount, signInUrl, authConfigured } from '../lib/account.js';
import { setAccess } from '../lib/access.js';
import { installDesktopLinks, listenForAuthCallback, isDesktop } from '../lib/platform.js';
import { startSplash } from '../desktop/splash.js';
import { reloadOnStaleChunks } from '../lib/buildinfo.js';
import '../styles/global.css';
import './editor.css';
import './editor-ref.css';
import './editor-theme.css';
import './editor-maxs.css';
import './editor-shared.css';
import './editor-mobile.css';
import './v2/v2.css';
import { initTheme } from './theme.js';

initTheme(); // light (default) or dark — the light override sheets are added only for light

const root = createRoot(document.getElementById('root'));

// Windows app launch: the splash (editor.html) is already on screen; the editor boots underneath it.
const splash = startSplash({
  // First launch (or changed documents): the privacy & terms notice, before the editor or sign-in.
  beforeEnd: () => import('../desktop/consent.js').then((m) => m.ensureConsent()),
});
/** Show what boot produced — after the splash sequence when there is one. */
const reveal = () => splash?.reveal();
const offlineError = (e) => !navigator.onLine || (e instanceof TypeError && /fetch|network/i.test(e.message));
/** Leave this page — after the splash sequence when there is one. */
const leaveTo = (url) => (splash ? splash.leave(url) : location.replace(url));

/** Resolves once the editor has actually painted its workspace (or after 15 s at most). */
async function editorPainted() {
  const t = Date.now();
  while (!document.querySelector('#root [class*=timeline]') && Date.now() - t < 15000) await new Promise((r) => setTimeout(r, 50));
  await document.fonts?.ready;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

function Gate({ title, text, action, loading }) {
  return (
    <div className="fe-gate" role={loading ? 'status' : undefined} aria-live="polite">
      <div className="fe-gate__box">
        <img className="fe-gate__logo" src="/brand/flare-edit-icon-180.png" alt="" width="56" height="56" />
        <h1>{title}</h1>
        {text && <p>{text}</p>}
        {loading && (
          <span className="fe-gate__bar" aria-hidden="true">
            <i />
          </span>
        )}
        {action}
      </div>
    </div>
  );
}

/** FLARE EDIT requires an account: no session → sign in (and come back here); then load the plan. */
async function boot() {
  root.render(<Gate title="FLARE EDIT" text="Opening your editor…" loading />);
  // Local design preview without signing in (dev server only — removed from production builds).
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('preview')) {
    window.__FE_PREVIEW = true;
    setAccess({ tier: 4, plan_id: 'ultra', plan_name: 'FLARE EDIT ULTRA', email: 'preview@example.com' });
    const { default: EditorApp } = await import('./EditorApp.jsx');
    root.render(<EditorApp />);
    return;
  }
  if (!authConfigured()) {
    root.render(<Gate title="Accounts are being set up" text="Sign-in isn’t configured on this deployment yet. Please check back shortly." />);
    return reveal();
  }
  // Supabase Auth decides: a stored session only counts once getUser() confirms the account exists.
  const session = await verifiedSession();
  if (!session) {
    await leaveTo(signInUrl());
    return;
  }
  // Windows app launch (the page showing the splash): signed-in users start on their dashboard,
  // and open the editor from there with ENTER STUDIO.
  if (splash) {
    // Just updated while editing? Go straight back to that project.
    const resume = isDesktop() ? await import('../desktop/resume.js').then((m) => m.takeResumeProject()).catch(() => null) : null;
    await leaveTo(resume ? `/editor.html?project=${encodeURIComponent(resume)}` : '/account.html?view=dashboard');
    return;
  }
  try {
    const account = await getAccount();
    if (!account) {
      // Auth account exists but its profile row is missing → restore it from the dashboard.
      root.render(
        <Gate
          title="Restore your profile"
          text={`You're signed in as ${session.user.email}, but this account's FLARE EDIT profile is missing. Restore it from your dashboard to keep editing.`}
          action={
            <button className="fe-gate__btn" onClick={() => location.assign('/account.html?view=dashboard')}>
              Restore my profile
            </button>
          }
        />,
      );
      return reveal();
    }
    setAccess(account);
  } catch (e) {
    root.render(
      <Gate
        title={offlineError(e) ? 'You’re offline' : 'We couldn’t load your plan'}
        text={
          offlineError(e)
            ? 'FLARE EDIT needs an internet connection when it starts, to check your account and plan. Connect to the internet and try again.'
            : e.message
        }
        action={
          <button className="fe-gate__btn" onClick={() => location.reload()}>
            Try again
          </button>
        }
      />,
    );
    return reveal();
  }
  const { default: EditorApp } = await import('./EditorApp.jsx');
  root.render(
    <StrictMode>
      <EditorApp />
    </StrictMode>,
  );
  if (splash) {
    await editorPainted();
    await reveal();
  }
  watchSignOut(session.user.id);
}

/**
 * While editing: if the session ends (signed out in another tab, expired, account deleted), cover the
 * editor at once with a sign-in prompt. The editor stays mounted underneath, so nothing is torn down.
 */
function watchSignOut(userId) {
  let shown = false;
  watchAuth((s) => {
    if (shown || (s && s.user.id === userId)) return;
    shown = true;
    const host = document.createElement('div');
    host.className = 'fe-gate-over';
    document.body.appendChild(host);
    createRoot(host).render(
      <Gate
        title="You’ve been signed out"
        text={s ? 'A different account signed in on this browser. Sign in again to keep editing.' : 'Your session ended or this account is no longer available. Sign in again to keep editing.'}
        action={
          <button className="fe-gate__btn" onClick={() => location.assign(signInUrl())}>
            Sign in
          </button>
        }
      />,
    );
  });
}

installDesktopLinks();
listenForAuthCallback((r) => r.ok && location.reload());
if (!isDesktop()) reloadOnStaleChunks(() => import('./projects.js').then((m) => m.flush()));
boot().then(() => isDesktop() && import('../desktop/updates.js').then((m) => m.checkForUpdates()));
