import { useEffect, useRef, useState } from 'react';
import { useProject, useUI, update, setUI, noteEdit } from '../store.js';
import { editionById } from '../features.js';
import { engine } from '../engine/engine.js';
import { toggleFullscreen, isFullscreen } from './Viewer.jsx';
import ToolRail from './ToolRail.jsx';
import { saveProject, fmtAgo } from '../projects.js';
import { useTheme, toggleTheme } from '../theme.js';
import UniversalSearch, { SearchButton } from './UniversalSearch.jsx';

/** Save status for the project pill: Saving… · Saved just now · Unsaved changes. */
function useSaveStatus() {
  const save = useUI((u) => u.save);
  const [, tick] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => tick((x) => x + 1), 20000);
    return () => clearInterval(iv);
  }, []);
  const st = save?.state;
  if (st === 'saving') return ['Saving…', 'is-saving'];
  if (st === 'dirty') return ['Unsaved changes', 'is-dirty'];
  if (st === 'error') return ['Not saved — click Save', 'is-error'];
  if (st === 'saved') return [`Saved ${fmtAgo(save.at)}`, 'is-saved'];
  return ['Not saved yet', ''];
}

export default function TopBar() {
  const tierNow = editionById(useUI((u) => u.version)).tier;
  const name = useProject((p) => p.name);
  const hasClips = useProject((p) => p.clips.length > 0);
  const [saved, savedCls] = useSaveStatus();
  const hasContent = useProject((p) => p.clips.length > 0 || p.media.length > 0);
  const input = useRef(null);
  const theme = useTheme();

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
          <i className="rb-mark rb-mark--logo" aria-hidden="true">
            <img src="/brand/flare-edit-icon-64.png" alt="" width="28" height="28" draggable="false" />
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
            onChange={(e) => (noteEdit(), update((p) => void (p.name = e.target.value), { history: false }))}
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
        <span className={`rb-save ${savedCls}`} title="Projects save automatically on this device. Ctrl+S saves now.">
          {saved}
        </span>
        <a className="rb-back" href="/" title="Close the editor — back to FLAMESONE — FLARE EDIT home" aria-label="Close editor">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
          </svg>
        </a>
      </div>

      <div className="rb-right">
        <SearchButton />
        <UniversalSearch />
        <button
          className="rb-btn rb-btn--text rb-btn--theme"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to the light theme' : 'Switch to the dark (black) theme'}
          aria-label={theme === 'dark' ? 'Light theme' : 'Dark theme'}
        >
          {theme === 'dark' ? (
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <circle cx="8" cy="8" r="3" />
              <path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
              <path d="M13.5 9.6A5.6 5.6 0 0 1 6.4 2.5a5.6 5.6 0 1 0 7.1 7.1Z" />
            </svg>
          )}
          <span className="rb-btn__lbl">{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
        <button className="rb-btn rb-btn--text" onClick={preview} disabled={!hasClips} title="Play the whole edit full screen">
          <svg viewBox="0 0 16 16" fill="currentColor">
            <path d="M5 3.5v9l7-4.5z" />
          </svg>
          Preview
        </button>
        <button className="rb-btn rb-btn--text" onClick={() => setUI({ modal: { type: 'projects' } })} title="Projects — open a saved project or create a new one">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="2.5" width="5" height="5" rx="1.2" />
            <rect x="9" y="2.5" width="5" height="5" rx="1.2" />
            <rect x="2" y="9.5" width="5" height="5" rx="1.2" />
            <rect x="9" y="9.5" width="5" height="5" rx="1.2" />
          </svg>
          Projects
        </button>
        <button
          className="rb-btn rb-btn--text rb-btn--save"
          onClick={() => saveProject({ quiet: false, force: true }).catch(() => {})}
          disabled={!hasContent}
          title={hasContent ? 'Save the project on this device (Ctrl+S) — it also saves automatically' : 'Import media or add clips first'}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 2.5h8l2.5 2.5v8.5H3z" />
            <path d="M5.5 2.5v3h4.5v-3M5.5 13.5V9.5h5v4" />
          </svg>
          Save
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
