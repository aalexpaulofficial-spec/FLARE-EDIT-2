import { useEffect, useRef } from 'react';
import { useUI, setUI, getUI, useProject } from '../store.js';
import { MediaPanel } from './Panels.jsx';
import Inspector from './Inspector.jsx';

/**
 * Right column (reference layout): "Project media". While the left column shows AI
 * Tools, clip properties live there (reference); with any other tool open on the
 * left, the clip Properties (the full Inspector) are one tab away here instead.
 */
export default function SidePanel() {
  const side = useUI((u) => u.side);
  const panel = useUI((u) => u.panel);
  const selectedId = useUI((u) => u.selectedId);
  const count = useProject((p) => p.media.length);
  // Media open on the left → this column shows the clip Properties (no second media list).
  const mediaLeft = panel === 'media';
  // Properties or AI Tools on the left → this column is Project media.
  const propsHere = panel !== 'ai' && panel !== 'props' && !mediaLeft;
  const view = mediaLeft ? 'props' : propsHere ? side : 'media';
  const first = useRef(true);
  // Selections made from inside this column (e.g. "Add to timeline") keep the media in view.
  const fromSide = useRef(false);
  useEffect(() => {
    const down = (e) => {
      fromSide.current = !!e.target.closest?.('.side');
      // Clicking a clip (timeline or player) brings up its properties, even if already selected.
      if (e.target.closest?.('.tl-clip, .viewer__stage')) setTimeout(() => getUI().selectedId && getUI().panel !== 'ai' && getUI().panel !== 'props' && setUI({ side: 'props' }), 0);
    };
    window.addEventListener('pointerdown', down, true);
    return () => window.removeEventListener('pointerdown', down, true);
  }, []);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (fromSide.current || !propsHere) return;
    setUI({ side: selectedId ? 'props' : 'media' });
  }, [selectedId, propsHere]);

  const pick = () => document.querySelector('.lib input[type=file][accept*="video"]')?.click();

  return (
    <aside className={`side side--${view}`} aria-label={view === 'media' ? 'Project media' : 'Properties'}>
      <header className="side__head">
        {mediaLeft ? (
          <div className="side__title">
            <strong>Properties</strong>
          </div>
        ) : propsHere ? (
          <div className="side__tabs" role="tablist">
            <button type="button" role="tab" aria-selected={view === 'media'} className={view === 'media' ? 'is-on' : ''} onClick={() => setUI({ side: 'media' })}>
              Project media
            </button>
            <button type="button" role="tab" aria-selected={view === 'props'} className={view === 'props' ? 'is-on' : ''} onClick={() => setUI({ side: 'props' })}>
              Properties
            </button>
          </div>
        ) : (
          <div className="side__title">
            <button type="button" className="side__ico" onClick={() => setUI({ panel: 'stock' })} title="Browse stock media" aria-label="Browse stock media">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
                <path d="M2.5 4h11M4.5 8h7M6.5 12h3" />
              </svg>
            </button>
            <strong>Project media</strong>
            <button type="button" className="side__ico" onClick={pick} title="Import media" aria-label="Import media">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M8 10.5V3M5 6l3-3 3 3M3 10.5V13h10v-2.5" />
              </svg>
            </button>
          </div>
        )}
        {view === 'media' && (
          <span className="side__count">
            {count} {count === 1 ? 'Item' : 'Items'}
          </span>
        )}
      </header>
      <div className="side__body">
        {view === 'media' ? (
          <div className="side__scroll">
            <MediaPanel />
          </div>
        ) : (
          <Inspector />
        )}
      </div>
    </aside>
  );
}
