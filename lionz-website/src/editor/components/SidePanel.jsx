import { useEffect, useRef } from 'react';
import { useUI, setUI, getUI, useProject } from '../store.js';
import { MediaPanel } from './Panels.jsx';
import Inspector from './Inspector.jsx';

/**
 * Right column (reference layout): "Project media" grid, with the clip Properties
 * (the full Inspector) one tab away. Selecting a clip shows its properties;
 * clearing the selection returns to the media.
 */
export default function SidePanel() {
  const side = useUI((u) => u.side);
  const selectedId = useUI((u) => u.selectedId);
  const count = useProject((p) => p.media.length);
  const first = useRef(true);
  // Selections made from inside this column (e.g. "Add to timeline") keep the media in view.
  const fromSide = useRef(false);
  useEffect(() => {
    const down = (e) => {
      fromSide.current = !!e.target.closest?.('.side');
      // Clicking a clip (timeline or player) always brings up its properties, even if already selected.
      if (e.target.closest?.('.tl-clip, .viewer__stage')) setTimeout(() => getUI().selectedId && setUI({ side: 'props' }), 0);
    };
    window.addEventListener('pointerdown', down, true);
    return () => window.removeEventListener('pointerdown', down, true);
  }, []);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (fromSide.current) return;
    setUI({ side: selectedId ? 'props' : 'media' });
  }, [selectedId]);

  return (
    <aside className={`side side--${side}`} aria-label={side === 'media' ? 'Project media' : 'Properties'}>
      <header className="side__head">
        <div className="side__tabs" role="tablist">
          <button type="button" role="tab" aria-selected={side === 'media'} className={side === 'media' ? 'is-on' : ''} onClick={() => setUI({ side: 'media' })}>
            Project media
          </button>
          <button type="button" role="tab" aria-selected={side === 'props'} className={side === 'props' ? 'is-on' : ''} onClick={() => setUI({ side: 'props' })}>
            Properties
          </button>
        </div>
        {side === 'media' && (
          <span className="side__count">
            {count} {count === 1 ? 'item' : 'items'}
          </span>
        )}
      </header>
      <div className="side__body">
        {side === 'media' ? (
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
