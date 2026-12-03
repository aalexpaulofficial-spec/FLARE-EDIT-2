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

function Gate({ title, text, action }) {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center', color: '#fff' }}>
      <div style={{ maxWidth: 420, display: 'grid', gap: 14, justifyItems: 'center' }}>
        <b style={{ fontFamily: 'Sora, Inter, sans-serif', letterSpacing: '.16em', fontSize: 14 }}>FLAMESONE</b>
        <h1 style={{ margin: 0, fontFamily: 'Sora, Inter, sans-serif', fontSize: 24 }}>{title}</h1>
        <p style={{ margin: 0, color: 'rgba(255,255,255,.6)', lineHeight: 1.6 }}>{text}</p>
        {action}
      </div>
    </div>
  );
}

/** FLARE EDIT requires an account: no session → sign in (and come back here); then load the plan. */
async function boot() {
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
          <button className="btn btn--light btn--sm" onClick={() => location.reload()}>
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
