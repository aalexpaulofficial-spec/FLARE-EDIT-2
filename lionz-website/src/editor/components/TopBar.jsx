import { useEffect, useRef, useState } from 'react';
import { useProject, useUI, update, setUI, subscribe, getProject } from '../store.js';
import { editionById } from '../features.js';
import { engine } from '../engine/engine.js';
import { toggleFullscreen, isFullscreen } from './Viewer.jsx';
import ToolRail from './ToolRail.jsx';

/** "Last edit 2 min ago" — tracks real edits to the project in this session. */
function useLastEdit() {
  const [at, setAt] = useState(null);
  const [, tick] = useState(0);
  useEffect(() => {
    let last = getProject();
    const off = subscribe(() => {
      const p = getProject();
      if (p !== last) {
        last = p;
        setAt(Date.now());
      }
    });
    const iv = setInterval(() => tick((x) => x + 1), 20000);
    return () => {
      off();
      clearInterval(iv);
    };
  }, []);
  if (!at) return 'No changes yet';
  const m = Math.floor((Date.now() - at) / 60000);
  return m < 1 ? 'Last edit just now' : `Last edit ${m} min ago`;
}

export default function TopBar() {
  const tierNow = editionById(useUI((u) => u.version)).tier;
  const name = useProject((p) => p.name);
  const hasClips = useProject((p) => p.clips.length > 0);
  const saved = useLastEdit();
  const input = useRef(null);

  const preview = () => {
    if (!hasClips) return;
    engine.seek(0);
    if (!isFullscreen()) toggleFullscreen();
    engine.play();
  };

  return (
    <header className="topbar rb-top">
      <div className="rb-left">
        <a className="rb-wordmark" href="/" title="FLAMESONE — FLARE EDIT home" aria-label={`FLAMESONE — FLARE EDIT V${tierNow} version`}>
          <i className="rb-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8.5 5.5v13M8.5 5.5h8M8.5 12h6" />
            </svg>
          </i>
          <span>
            FLARE EDIT <em>V{tierNow}</em>
          </span>
        </a>
        <ToolRail />
      </div>

      {/* Project pill (reference): name · last edit · close */}
      <div className="rb-center">
        <label className="rb-name">
          <input
            ref={input}
            value={name}
            onChange={(e) => update((p) => void (p.name = e.target.value), { history: false })}
            aria-label="Project name"
            spellCheck={false}
            size={Math.max(6, Math.min(28, name.length + 1))}
          />
          <button className="rb-name__edit" type="button" onClick={() => input.current?.select()} aria-label="Rename project" title="Rename project">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round">
              <path d="M10.5 3.2 12.8 5.5 6 12.3H3.7V10z" />
              <path d="M3 14h10" strokeLinecap="round" />
            </svg>
          </button>
        </label>
        <span className="rb-save" title="Changes are kept while this tab is open — Export to save a video file">
          {saved}
        </span>
        <a className="rb-back" href="/" title="Close the editor — back to FLAMESONE — FLARE EDIT home" aria-label="Close editor">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
          </svg>
        </a>
      </div>

      <div className="rb-right">
        <button className="rb-btn rb-btn--text" onClick={preview} disabled={!hasClips} title="Play the whole edit full screen">
          <svg viewBox="0 0 16 16" fill="currentColor">
            <path d="M5 3.5v9l7-4.5z" />
          </svg>
          Preview
        </button>
        <button className="rb-btn rb-btn--text is-disabled" disabled title="Sharing is coming soon" aria-disabled="true">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11.5" cy="4" r="1.8" />
            <circle cx="4.5" cy="8" r="1.8" />
            <circle cx="11.5" cy="12" r="1.8" />
            <path d="M6.1 7.1 9.9 4.9M6.1 8.9l3.8 2.2" />
          </svg>
          Share
        </button>
        <button className="rb-btn rb-btn--render" onClick={() => setUI({ modal: { type: 'export' } })} disabled={!hasClips} title={hasClips ? 'Export the video' : 'Add clips to export'}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 2.5v7M5 6.5l3 3 3-3M3 10.5v2.5h10v-2.5" />
          </svg>
          Export
        </button>
        <a className="rb-avatar" href="/account.html?view=dashboard" title="Your account — plan, payments and notifications" aria-label="Account">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 8a2.8 2.8 0 1 0 0-5.6A2.8 2.8 0 0 0 8 8Zm-5 6c.6-2.6 2.6-4 5-4s4.4 1.4 5 4" />
          </svg>
        </a>
      </div>
    </header>
  );
}
