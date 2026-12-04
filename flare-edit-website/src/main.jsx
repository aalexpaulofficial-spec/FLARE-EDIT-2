import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { isDesktop } from './lib/platform.js';
import './styles/global.css';

// The website's landing page isn't part of the Windows app: any link home goes to the editor there
// (which asks to sign in when needed).
if (isDesktop()) {
  location.replace('/editor.html');
} else {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
