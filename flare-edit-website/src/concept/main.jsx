import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import ConceptEditor from './ConceptEditor.jsx';
import '../styles/global.css';
import './concept.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ConceptEditor />
  </StrictMode>,
);
