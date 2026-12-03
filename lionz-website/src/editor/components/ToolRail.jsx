import { useEffect, useRef, useState } from 'react';
import { useUI, setUI, useProject, update, ASPECTS } from '../store.js';
import { EDITIONS } from '../features.js';
import { setVersion, tier, requireFeature, requireTier } from '../actions.js';
import { planById, fmtINR } from '../billing.js';
import { FPS_OPTIONS } from '../timeStore.js';
import { RES } from './Modals.jsx';

/** Kept for the "All tools" panel. */
export const MAIN_TOOLS = [
  { id: 'media', label: 'Media', icon: 'folder' },
  { id: 'titles', label: 'Titles', icon: 'title' },
  { id: 'audio', label: 'Audio', icon: 'music' },
  { id: 'effects', label: 'Effects', icon: 'wand' },
  { id: 'transitions', label: 'Transitions', icon: 'transition' },
];
export const MORE_TOOLS = [
  { id: 'color', label: 'Color', icon: 'color', tier: 2, desc: 'Exposure, contrast, temperature & cinematic LUTs' },
];

const I = {
  media: (on) => (
    <path
      fill={on ? 'currentColor' : 'none'}
      d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"
    />
  ),
  stock: () => (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <path d="M7.5 3v18M16.5 3v18M3 7.5h4.5M3 12h18M3 16.5h4.5M16.5 7.5H21M16.5 16.5H21" />
    </>
  ),
  audio: () => (
    <>
      <path d="M9 18V5l12-2v13M9 9l12-2" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </>
  ),
  image: () => (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
    </>
  ),
  titles: () => <path d="M4 7V4h16v3M9 20h6M12 4v16" />,
  effects: () => (
    <>
      <path d="M15 3.5c.4 2.6 1.4 3.6 4 4-2.6.4-3.6 1.4-4 4-.4-2.6-1.4-3.6-4-4 2.6-.4 3.6-1.4 4-4z" />
      <path d="M7 13c.25 1.6.9 2.25 2.5 2.5-1.6.25-2.25.9-2.5 2.5-.25-1.6-.9-2.25-2.5-2.5 1.6-.25 2.25-.9 2.5-2.5z" />
      <path d="m3.5 20.5 2-2M10.5 12.5l1.5-1.5" />
    </>
  ),
  transitions: () => (
    <>
      <rect x="2.5" y="5" width="8" height="14" rx="2" />
      <path d="M14 5h5.5a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H14" strokeDasharray="2.2 2.2" />
      <path d="m13 9.5 2.5 2.5-2.5 2.5M10.5 12h5" />
    </>
  ),
  ai: () => (
    <>
      <path d="M10 3.5c.45 3.6 1.9 5.05 5.5 5.5-3.6.45-5.05 1.9-5.5 5.5-.45-3.6-1.9-5.05-5.5-5.5 3.6-.45 5.05-1.9 5.5-5.5z" />
      <path d="M17.5 13.5c.25 1.9 1.1 2.75 3 3-1.9.25-2.75 1.1-3 3-.25-1.9-1.1-2.75-3-3 1.9-.25 2.75-1.1 3-3z" />
    </>
  ),
  templates: () => (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <path d="M11 3 9 21M10 12h11M15.5 12v9" />
    </>
  ),
  presets: () => (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <path d="M3 9h18M9 21V9" />
    </>
  ),
};


/** Rail items exactly as in the reference: Media · Stock · Audio · Image · Titles · Effect · Presets. */
export const RAIL = [
  { id: 'media', label: 'Media' },
  { id: 'stock', label: 'Stock' },
  { id: 'titles', label: 'Titles' },
  { id: 'transitions', label: 'Transitions', small: true },
  { id: 'effects', label: 'Effects', icon: 'effects' },
  { id: 'templates', label: 'Templates', small: true },
  { id: 'ai', label: 'AI Studio', small: true },
];

const ASPECT_LIST = [
  ['16:9', 'Landscape'],
  ['9:16', 'Portrait'],
  ['1:1', 'Square'],
  ['4:5', 'Social'],
  ['21:9', 'Cinema'],
];
const RES_SHORT = { 720: '720p', 1080: '1080p', 1440: '2K', 2160: '4K' };

/** Output size for an aspect + resolution (same maths as the Export dialog). */
export function outputSize(aspect, resId) {
  const [aw, ah] = ASPECTS[aspect] || ASPECTS['16:9'];
  const r = RES.find((x) => x.id === resId) || RES[1];
  const k = r.long / Math.max(aw, ah);
  return [Math.round((aw * k) / 2) * 2, Math.round((ah * k) / 2) * 2];
}

/** Settings (⚙): project Aspect Ratio · Resolution · Frame Rate, plus editor preferences. */
function Settings({ onClose }) {
  const version = useUI((u) => u.version);
  const owned = useUI((u) => u.owned) || 0;
  const snapping = useUI((u) => u.snapping);
  const aspect = useProject((p) => p.aspect);
  const resolution = useProject((p) => p.resolution || '1080');
  const fps = useProject((p) => p.fps || 30);
  const ref = useRef(null);
  useEffect(() => {
    const out = (e) => !ref.current?.contains(e.target) && !e.target.closest('.rail-gear') && !e.target.closest('.modal-scrim') && onClose();
    const esc = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', out);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', out);
      window.removeEventListener('keydown', esc);
    };
  }, [onClose]);
  const T = tier();
  const [W, H] = outputSize(aspect, resolution);
  return (
    <div className="stg" ref={ref} role="dialog" aria-label="Settings">
      <header className="stg__head">
        <strong>Settings</strong>
        <button className="stg__x" onClick={onClose} aria-label="Close settings">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </header>

      <div className="stg__sec">
        <span className="stg__lab">Aspect Ratio</span>
        <div className="stg__aspects" role="radiogroup" aria-label="Aspect ratio">
          {ASPECT_LIST.map(([id, name]) => {
            const [aw, ah] = ASPECTS[id];
            const k = 18 / Math.max(aw, ah);
            return (
              <button key={id} type="button" role="radio" aria-checked={aspect === id} className={aspect === id ? 'is-on' : ''} onClick={() => update((d) => void (d.aspect = id))} title={`${name} ${id}`}>
                <i style={{ width: Math.round(aw * k), height: Math.round(ah * k) }} />
                <b>{id}</b>
              </button>
            );
          })}
        </div>
      </div>

      <div className="stg__sec">
        <span className="stg__lab">Resolution</span>
        <div className="stg__seg" role="radiogroup" aria-label="Resolution">
          {RES.map((r) => (
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={resolution === r.id}
              className={resolution === r.id ? 'is-on' : ''}
              title={r.label + (r.tier > T ? ' — FLARE EDIT PRO' : '')}
              onClick={() => (r.tier <= T || requireFeature('export4k', `${r.label} export`)) && update((d) => void (d.resolution = r.id))}
            >
              {RES_SHORT[r.id]}
              {r.tier > T && <em>PRO</em>}
            </button>
          ))}
        </div>
      </div>

      <div className="stg__sec">
        <span className="stg__lab">Frame Rate</span>
        <div className="stg__seg" role="radiogroup" aria-label="Frame rate">
          {FPS_OPTIONS.map((v) => (
            <button key={v} type="button" role="radio" aria-checked={fps === v} className={fps === v ? 'is-on' : ''} onClick={() => update((d) => void (d.fps = v))}>
              {v}
            </button>
          ))}
        </div>
      </div>

      <div className="stg__out">
        <span>Output</span>
        <b>
          {W} × {H} · {fps} fps
        </b>
      </div>

      <div className="stg__sep" />
      <button type="button" className="stg__row" onClick={() => setUI({ snapping: !snapping })} role="switch" aria-checked={!!snapping}>
        Magnetic snapping <i className={`stg__switch ${snapping ? 'is-on' : ''}`} />
      </button>
      <label className="stg__row">
        Edition
        <select value={version} onChange={(e) => setVersion(e.target.value)}>
          {EDITIONS.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
              {e.tier > owned ? ` — unlock ${fmtINR(planById(e.id).inr)}` : ''}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="stg__row"
        onClick={() => {
          setUI({ modal: { type: 'shortcuts' } });
          onClose();
        }}
      >
        Keyboard shortcuts <kbd>?</kbd>
      </button>
    </div>
  );
}

export default function ToolRail() {
  const panel = useUI((u) => u.panel);
  const side = useUI((u) => u.side);
  const version = useUI((u) => u.version);
  const ed = EDITIONS.find((e) => e.id === version) || EDITIONS[EDITIONS.length - 1];
  const [settings, setSettings] = useState(false);
  return (
    <nav className="rail rb-rail" aria-label="Tools">
      {RAIL.map((t) => {
        // Media lives in the right column (Project media); every other tool opens in the left panel.
        const on = t.id === 'media' ? side === 'media' : t.match ? t.match.includes(panel) : panel === t.id;
        return (
          <button key={t.id} className={`rb-item ${on ? 'is-active' : ''} ${t.small ? 'rb-item--small' : ''}`} onClick={() => setUI(t.id === 'media' ? { side: 'media' } : { panel: t.id })} aria-pressed={on} title={t.label}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {I[t.icon || t.id](on)}
            </svg>
            <span className="rb-item__label">{t.label}</span>
          </button>
        );
      })}
      {/* FLARE 1.0 (video generation) — purple button directly below AI Studio */}
      <button className="rb-brand rb-brand--rail" onClick={() => requireTier(4, 'FLARE 1.0') && setUI({ aiEditor: true })} title="FLARE 1.0 — generate and edit video with a prompt (V4 ULTRA)" aria-label="Open FLARE 1.0">
        <span className="rb-logo">
          <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8.5 5.5v13M8.5 5.5h8M8.5 12h6" />
          </svg>
        </span>
        <span className="rb-brand__name">FLARE 1.0</span>
      </button>
      <span className="rb-spacer" />
      <button className="rb-item rb-item--icon" onClick={() => setUI({ modal: { type: 'shortcuts' } })} title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round">
          <circle cx="8" cy="8" r="6" />
          <path d="M6.3 6.2a1.8 1.8 0 1 1 2.5 1.7c-.5.2-.8.6-.8 1.1v.4M8 11.3v.1" />
        </svg>
      </button>
      <button className={`rb-item rb-item--icon rail-gear ${settings ? 'is-active' : ''}`} onClick={() => setSettings((s) => !s)} title="Settings — aspect ratio, resolution, frame rate" aria-label="Settings">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.9 1.8h2.2l.35 1.6c.4.15.78.37 1.12.64l1.56-.5 1.1 1.9-1.21 1.1a4.6 4.6 0 0 1 0 1.3l1.21 1.1-1.1 1.9-1.56-.5c-.34.27-.72.49-1.12.64l-.35 1.6H6.9l-.35-1.6a4.6 4.6 0 0 1-1.12-.64l-1.56.5-1.1-1.9 1.21-1.1a4.6 4.6 0 0 1 0-1.3L2.77 5.44l1.1-1.9 1.56.5c.34-.27.72-.49 1.12-.64z" />
          <circle cx="8" cy="8" r="1.9" />
        </svg>
      </button>
      {settings && <Settings onClose={() => setSettings(false)} />}
    </nav>
  );
}
