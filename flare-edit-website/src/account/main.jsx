import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AccountApp from './AccountApp.jsx';
import { installDesktopLinks, listenForAuthCallback, isDesktop } from '../lib/platform.js';
import { reloadOnStaleChunks } from '../lib/buildinfo.js';
import '../styles/global.css';
import './account.css';

// Windows app: external links open in the browser; Google sign-in and email confirmation come back
// to the app (loopback callback). On success the account page follows the new session to the dashboard.
installDesktopLinks();
if (!isDesktop()) reloadOnStaleChunks();
listenForAuthCallback((r) => {
  if (r.error) {
    const u = new URL(location.href);
    u.searchParams.set('view', 'signin');
    u.searchParams.set('error_description', r.error);
    location.replace(u);
  }
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AccountApp />
  </StrictMode>,
);

// Windows app: the dashboard is the first page it opens, so app/editor update checks run here too
// (and confirm the active editor build started, which stops the automatic rollback).
if (isDesktop()) setTimeout(() => import('../desktop/updates.js').then((m) => m.checkForUpdates()), 1200);
