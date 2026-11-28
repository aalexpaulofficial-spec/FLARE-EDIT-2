import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import EditorApp from './EditorApp.jsx';
import '../styles/global.css';
import './editor.css';
import './editor-ref.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <EditorApp />
  </StrictMode>,
);
