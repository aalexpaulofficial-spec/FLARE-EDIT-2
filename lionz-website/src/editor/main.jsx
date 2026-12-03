import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { getSession, getAccount, signInUrl, authConfigured } from '../lib/account.js';
import { setAccess } from '../lib/access.js';
import '../styles/global.css';
import './editor.css';
import './editor-ref.css';
import './editor-theme.css';
import './editor-maxs.css';

const root = createRoot(document.getElementById('root'));

function Gate({ title, text, action, loading }) {
  return (
    <div className="fe-gate" role={loading ? 'status' : undefined} aria-live="polite">
      <div className="fe-gate__box">
        <span className="fe-gate__mark" aria-hidden="true">F</span>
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
    return;
  }
  const session = await getSession();
  if (!session) {
    location.replace(signInUrl());
    return;
  }
  try {
    const account = await getAccount();
    if (!account) throw new Error('Your profile is still being created — refresh in a moment.');
    setAccess(account);
  } catch (e) {
    root.render(
      <Gate
        title="We couldn’t load your plan"
        text={e.message}
        action={
          <button className="fe-gate__btn" onClick={() => location.reload()}>
            Try again
          </button>
        }
      />,
    );
    return;
  }
  const { default: EditorApp } = await import('./EditorApp.jsx');
  root.render(
    <StrictMode>
      <EditorApp />
    </StrictMode>,
  );
}

boot();
