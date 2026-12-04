import { useUI, useProject } from '../store.js';
import { engine } from '../engine/engine.js';

/** Render Preview: render the timeline once for smooth playback (export is unaffected). */
export default function RenderButton() {
  const r = useUI((u) => u.previewRender) || { state: 'none' };
  const empty = useProject((p) => p.clips.length === 0);
  if (r.state === 'rendering') {
    const pct = Math.round((r.progress || 0) * 100);
    return (
      <button className="vr-render is-busy" onClick={() => engine.cancelRender()} title="Click to cancel rendering" style={{ '--pct': `${pct}%` }}>
        <span className="vr-render__spin" aria-hidden="true" />
        <span className="vr-render__word">Rendering </span>
        {pct}%
      </button>
    );
  }
  if (r.state === 'ready') {
    return (
      <button className="vr-render is-ready" onClick={() => engine.renderPreview()} title="Every section is rendered and up to date — playback is smooth. Edited sections turn red and only those are rendered again.">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3.5 8.4 6.6 11.4 12.5 5" />
        </svg>
        Rendered
      </button>
    );
  }
  return (
    <button className="vr-render" disabled={empty} onClick={() => engine.renderPreview()} title="Render preview — renders only the red (not yet rendered or changed) sections for smooth playback. Green sections are kept. The original media and the final export are not affected.">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="3" width="12" height="10" rx="2" />
        <path d="m6.8 6 3.2 2-3.2 2z" />
      </svg>
      Render
    </button>
  );
}
