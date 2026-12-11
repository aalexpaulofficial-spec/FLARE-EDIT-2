import { useState } from 'react';
import { useUI } from '../store.js';
import { aiTranslate, LANGS } from '../ai/translate.js';
import { aiToolLocked, requireAiTool } from '../ai/tiers.js';
import { AiLock } from './AiTools.jsx';

/**
 * AI Translation (Filmora-style parameter settings): translate the speech in the selected clip
 * or the whole timeline into captions in another language. Runs on the user's device.
 */
export default function AiTranslate({ disabled }) {
  const selectedId = useUI((u) => u.selectedId);
  const busy = useUI((u) => !!u.busy);
  const [scope, setScope] = useState('timeline');
  const [mode, setMode] = useState('translate');
  const [source, setSource] = useState('Auto detect');
  const [target, setTarget] = useState('English (US)');
  const locked = aiToolLocked('captions');
  const swap = () => {
    if (source === 'Auto detect') return;
    setSource(target);
    setTarget(source);
  };
  return (
    <div className="aix-box aix-translate">
      <div className="aix-tr__hero">
        <b>AI Translation</b>
        <span>Translates the speech in your video and audio clips and adds captions in another language.</span>
      </div>
      <label className="aix-tr__field">
        <span>Choose file to convert</span>
        <select value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="timeline">The entire timeline sequence</option>
          <option value="selected">Selected clip only</option>
        </select>
      </label>
      <label className="aix-tr__field">
        <span>Translation type</span>
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="translate">Translate captions</option>
          <option value="bilingual">Bilingual captions (original + translation)</option>
          <option value="voice" disabled>
            Translate voice and caption (coming soon)
          </option>
        </select>
      </label>
      <div className="aix-tr__langs">
        <label className="aix-tr__field">
          <span>Source language</span>
          <select value={source} onChange={(e) => setSource(e.target.value)}>
            <option>Auto detect</option>
            {LANGS.map(([l]) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <button type="button" className="aix-tr__swap" onClick={swap} title="Swap languages" aria-label="Swap languages" disabled={source === 'Auto detect'}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7" />
          </svg>
        </button>
        <label className="aix-tr__field">
          <span>Target language</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            {LANGS.map(([l]) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="aix-note">
        Runs on your device. The speech model downloads once the first time; translating into Indian and some other languages downloads a larger multilingual model (≈600 MB) once.
      </p>
      <button
        className="aix-go"
        disabled={disabled || busy}
        onClick={() => requireAiTool('captions') && aiTranslate({ scope, selectedId, source, target, mode })}
      >
        {locked ? (
          <>
            Translate <AiLock tool="captions" />
          </>
        ) : (
          'Translate'
        )}
      </button>
    </div>
  );
}
