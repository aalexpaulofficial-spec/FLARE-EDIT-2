import { useEffect, useRef, useState } from 'react';
import { useUI, setUI, useProject, update, ASPECTS } from '../store.js';
import { EDITIONS } from '../features.js';
import { setVersion, tier, requireFeature, requireTier } from '../actions.js';
import { planById, fmtUSD } from '../billing.js';
import { RES, planTag } from './Modals.jsx';
import { BUILD } from '../../lib/buildinfo.js';
const BUILD_LABEL = BUILD.build === 'dev' ? 'dev' : BUILD.build.slice(0, 8).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');

/** Kept for the "All tools" panel. */
export const MAIN_TOOLS = [
  { id: 'media', label: 'Media', icon: 'folder' },
  { id: 'titles', label: 'Titles', icon: 'title' },
  { id: 'audio', label: 'Audio', icon: 'music' },
  { id: 'effects', label: 'Effects', icon: 'wand' },
  { id: 'filters', label: 'Filters', icon: 'filters' },
  { id: 'transitions', label: 'Transitions', icon: 'transition' },
];
export const MORE_TOOLS = [
  { id: 'color', label: 'Color', icon: 'color', tier: 2, desc: 'Exposure, contrast, temperature & cinematic LUTs' },
];

const I = {
  // Clip Properties: adjustment sliders
  props: () => (
    <>
      <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
      <circle cx="15" cy="6" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="18" r="2" />
    </>
  ),
  media: () => <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />,
  gear: () => (
    <>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  help: () => (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01" />
    </>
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
  // AI Tools: the letters “AI” in the FLARE EDIT gradient (soft glow in CSS)
  ai: () => (
    <>
      <defs>
        <linearGradient id="feAiGrad" x1="4" y1="6" x2="20" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#006adc" />
          <stop offset="0.55" stopColor="#c054ff" />
          <stop offset="1" stopColor="#ff387b" />
        </linearGradient>
      </defs>
      <text x="12" y="17.6" textAnchor="middle" fontSize="15" fontWeight="900" letterSpacing="0.4" fontFamily="'Inter Tight', Inter, system-ui, sans-serif" fill="url(#feAiGrad)" stroke="none">
        AI
      </text>
    </>
  ),
  fx: () => (
    <>
      <rect x="2.5" y="3.5" width="19" height="17" rx="3" />
      <path d="M10.5 8H8.5a1.5 1.5 0 0 0-1.5 1.5V17M5.5 12H9.5M13 11l4.5 6M17.5 11 13 17" />
    </>
  ),
  filters: () => (
    <>
      <circle cx="9" cy="9.5" r="5.5" />
      <circle cx="15" cy="9.5" r="5.5" />
      <circle cx="12" cy="15" r="5.5" />
    </>
  ),
  split: () => (
    <>
      <rect x="2.5" y="4" width="19" height="16" rx="2.5" />
      <path d="M12 4v16" />
      <path d="M5.5 9.5h3M15.5 14.5h3" />
    </>
  ),
  templates: () => (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <path d="M11 3 9 21M10 12h11M15.5 12v9" />
    </>
  ),
  studio: () => (
    <>
      <circle cx="12" cy="9" r="3.2" />
      <path d="M12 12.2v4M8.5 20.5h7M5.5 9a6.5 6.5 0 0 0 13 0" />
    </>
  ),
  presets: () => (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
      <path d="M3 9h18M9 21V9" />
    </>
  ),
};


/** Top toolbar order: AI Tools · Project Folder · Clip Settings · Stock · Titles · Transitions · Effects · Filters · Split Screen (then Help · Settings). */
export const RAIL = [
  { id: 'ai', label: 'AI Tools', ai: true, title: 'AI Tools — Object Remover, Portrait Cutout, Relight, Face Mosaic and more' },
  { id: 'media', label: 'Project Folder' },
  { id: 'props', label: 'Clip Settings', title: 'Clip Settings — properties of the selected clip' },
  { id: 'stock', label: 'Stock' },
  { id: 'titles', label: 'Titles' },
  { id: 'transitions', label: 'Transitions', small: true },
  { id: 'effects', label: 'Effects', icon: 'fx' },
  { id: 'filters', label: 'Filters', icon: 'filters' },
  { id: 'templates', label: 'Split Screen', icon: 'split', small: true },
  { id: 'studio', label: 'Studio', title: 'Studio — Recorder, Teleprompter, Brand Kit, Templates (new in V2)', isNew: true },
];

const ASPECT_LIST = [
  ['16:9', 'Landscape'],
  ['9:16', 'Vertical'],
  ['1:1', 'Square'],
  ['4:5', 'Portrait'],
  ['21:9', 'Cinema'],
];
const RES_SHORT = { 720: '720p', 1080: '1080p', 1440: '2K', 2160: '4K', 4320: '8K', 5760: '10K' };

/** Output size for an aspect + resolution (same maths as the Export dialog). */
export function outputSize(aspect, resId) {
  const [aw, ah] = ASPECTS[aspect] || ASPECTS['16:9'];
  const r = RES.find((x) => x.id === resId) || RES[1];
  // Resolution names the short side (1080p = 1920×1080 landscape, 1080×1920 vertical) — same as Export.
  const k = Number(r.id) / Math.min(aw, ah);
  return [Math.round((aw * k) / 2) * 2, Math.round((ah * k) / 2) * 2];
}

/** Settings (⚙): project Aspect Ratio · Resolution · Frame Rate, plus editor preferences. */
function Settings({ onClose }) {
  const version = useUI((u) => u.version);
  const owned = useUI((u) => u.owned) || 0;
  const snapping = useUI((u) => u.snapping);
  const safeArea = useUI((u) => !!u.safeArea);
  const gridGuides = useUI((u) => !!u.gridGuides);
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
        <strong>Project Settings</strong>
        <button className="stg__x" onClick={onClose} aria-label="Close settings">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </header>

      <h4 className="stg__grp">Project</h4>
      <div className="stg__sec">
        <span className="stg__lab">Aspect Ratio</span>
        <div className="stg__aspects" role="radiogroup" aria-label="Aspect ratio">
          {ASPECT_LIST.map(([id, name]) => {
            const [aw, ah] = ASPECTS[id];
            const k = 18 / Math.max(aw, ah);
            return (
              <button key={id} type="button" role="radio" aria-checked={aspect === id} className={aspect === id ? 'is-on' : ''} onClick={() => update((d) => void (d.aspect = id))} title={`${name} ${id}`}>
                <span className="stg__ico"><i style={{ width: Math.max(6, Math.round(aw * k)), height: Math.max(6, Math.round(ah * k)) }} /></span>
                <b>{id}</b>
                <small>{name}</small>
              </button>
            );
          })}
        </div>
      </div>

      <div className="stg__sec">
        <span className="stg__lab">Resolution</span>
        <div className="stg__seg stg__seg--res" role="radiogroup" aria-label="Resolution">
          {RES.map((r) => (
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={resolution === r.id}
              className={resolution === r.id ? 'is-on' : ''}
              title={r.label + (r.tier > T ? ` — FLARE EDIT ${planTag(r.tier)}` : '')}
              onClick={() => (r.tier <= T || requireFeature(r.feature, `${r.label} export`)) && update((d) => void (d.resolution = r.id))}
            >
              <span>{RES_SHORT[r.id]}</span>
              {r.tier > T && <em className="stg__pro">{planTag(r.tier)}</em>}
            </button>
          ))}
        </div>
      </div>

      <div className="stg__sec">
        <span className="stg__lab">Frame Rate</span>
        <div className="stg__seg" role="radiogroup" aria-label="Frame rate">
          {[24, 30, 60].map((v) => (
            <button key={v} type="button" role="radio" aria-checked={fps === v} className={fps === v ? 'is-on' : ''} onClick={() => update((d) => void (d.fps = v))}>
              {v} <small>FPS</small>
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
      <h4 className="stg__grp">Preview</h4>
      <button type="button" className="stg__row" onClick={() => setUI({ safeArea: !safeArea })} role="switch" aria-checked={safeArea}>
        <span className="stg__rowtxt">
          Safe area<small>Title-safe and action-safe zones</small>
        </span>
        <i className={`stg__switch ${safeArea ? 'is-on' : ''}`} />
      </button>
      <button type="button" className="stg__row" onClick={() => setUI({ gridGuides: !gridGuides })} role="switch" aria-checked={gridGuides}>
        <span className="stg__rowtxt">
          Guides<small>Rule-of-thirds grid</small>
        </span>
        <i className={`stg__switch ${gridGuides ? 'is-on' : ''}`} />
      </button>

      <div className="stg__sep" />
      <h4 className="stg__grp">Editor</h4>
      <button type="button" className="stg__row" onClick={() => setUI({ snapping: !snapping })} role="switch" aria-checked={!!snapping}>
        Magnetic snapping <i className={`stg__switch ${snapping ? 'is-on' : ''}`} />
      </button>
      <label className="stg__row">
        Edition
        <select value={version} onChange={(e) => setVersion(e.target.value)}>
          {EDITIONS.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
              {e.tier > owned ? ` — unlock ${fmtUSD(planById(e.id).usd)}` : ''}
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
      <div className="stg__sep" />
      <h4 className="stg__grp">About</h4>
      <button
        type="button"
        className="stg__row"
        onClick={() => {
          setUI({ modal: { type: 'about' } });
          onClose();
        }}
      >
        About &amp; Check for Updates <span className="stg__ver">{BUILD_LABEL}</span>
      </button>
    </div>
  );
}

export default function ToolRail() {
  const panel = useUI((u) => u.panel);
  const side = useUI((u) => u.side);
  const version = useUI((u) => u.version);
  const ed = EDITIONS.find((e) => e.id === version) || EDITIONS[EDITIONS.length - 1];
  // In UI state so Universal Search (Ctrl/Cmd+K) can open Settings too.
  const settings = useUI((u) => !!u.settingsOpen);
  const setSettings = (v) => setUI((u) => ({ settingsOpen: typeof v === 'function' ? v(!!u.settingsOpen) : v }));
  return (
    <nav className="rail rb-rail" aria-label="Tools">
      {RAIL.map((t) => {
        // Every tool opens in the left panel; Project Folder is the default on entry.
        const on = t.match ? t.match.includes(panel) : panel === t.id;
        return (
          <button key={t.id} className={`rb-item ${on ? 'is-active' : ''} ${t.small ? 'rb-item--small' : ''} ${t.ai ? 'rb-item--ai' : ''}`} onClick={() => setUI({ panel: t.id, mPane: 'lib' })} aria-pressed={on} title={t.title || t.label}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {I[t.icon || t.id](on)}
            </svg>
            <span className="rb-item__label">{t.label}</span>
            {t.isNew && <i className="rb-item__new">NEW</i>}
          </button>
        );
      })}
      <span className="rb-spacer" />
      <button className="rb-item rb-item--icon" onClick={() => setUI({ modal: { type: 'shortcuts' } })} title="Help — keyboard shortcuts (?)" aria-label="Help">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {I.help()}
        </svg>
      </button>
      <button className={`rb-item rb-item--icon rail-gear ${settings ? 'is-active' : ''}`} onClick={() => setSettings((s) => !s)} title="Settings — aspect ratio, resolution, frame rate" aria-label="Settings">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {I.gear()}
        </svg>
      </button>
      {settings && <Settings onClose={() => setSettings(false)} />}
    </nav>
  );
}
