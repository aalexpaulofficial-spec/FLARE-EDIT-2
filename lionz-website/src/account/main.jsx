import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import AccountApp from './AccountApp.jsx';
import { installDesktopLinks, listenForAuthCallback } from '../lib/platform.js';
import '../styles/global.css';
import './account.css';

// Windows app: external links open in the browser; Google sign-in returns via flareedit://auth-callback
// (the account page then follows the new session to the dashboard or ?next=).
installDesktopLinks();
listenForAuthCallback((error) => {
  if (error) location.replace(`/account.html?view=signin&error_description=${encodeURIComponent(error.message || 'Google sign-in failed.')}`);
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AccountApp />
  </StrictMode>,
);
