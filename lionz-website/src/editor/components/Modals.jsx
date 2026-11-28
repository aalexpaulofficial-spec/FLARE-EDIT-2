import { useMemo, useRef, useState } from 'react';
import { useUI, setUI, useProject, projectDuration, ASPECTS, update, dismissToast } from '../store.js';
import { editionById, FEATURE_TIER } from '../features.js';
import { setVersion, tier, requireFeature } from '../actions.js';
import { engine, exportFormats } from '../engine/engine.js';
import { exportProject, canExportOffline } from '../engine/exporter.js';
import { formatTC, FPS_OPTIONS } from '../timeStore.js';
import { gradient } from '../../lib/color.js';
import { FxPreviewModal, TitlePreviewModal, SplitPreviewModal } from './FxLibrary.jsx';
import { VfxPreviewModal } from './VfxLibrary.jsx';
import { PricingPanel } from './Pricing.jsx';

function Shell({ children, onClose, wide }) {
  return (
    <div className="modal-scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${wide ? 'modal--wide' : ''}`} role="dialog" aria-modal="true">
        {onClose && (
          <button className="modal__x" onClick={onClose} aria-label="Close">
            ×
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

function UpgradeModal({ modal }) {
  const e = editionById(modal.edition);
  const close = () => setUI({ modal: null });
  return (
    <Shell onClose={close} wide>
      <PricingPanel initial={e.id} title={`${modal.label} is part of ${e.name}`} sub={`Unlock ${e.name} (${e.v}) to use it — your project stays exactly as it is. Higher plans include everything below them.`} />
    </Shell>
  );
}

export const RES = [
  { id: '720', label: '720p HD', long: 1280, tier: 1 },
  { id: '1080', label: '1080p Full HD', long: 1920, tier: 1 },
  { id: '1440', label: '1440p 2K', long: 2560, tier: 3 },
  { id: '2160', label: '2160p 4K', long: 3840, tier: 3 },
];

function ExportModal() {
  const p = useProject();
  const share = useUI((u) => !!u.modal?.share);
  const [shareMsg, setShareMsg] = useState('');
  const offline = useMemo(() => canExportOffline(), []);
  const formats = useMemo(
    () =>
      offline
        ? [
            { id: 'mp4', label: 'MP4 (H.264 + AAC)', ext: 'mp4' },
            { id: 'webm', label: 'WebM (VP9 + Opus)', ext: 'webm' },
          ]
        : exportFormats(),
    [offline],
  );
  // Resolution and frame rate are project settings (Settings panel) — the dialog edits the same values.
  const fps = p.fps || 30;
  const setFps = (v) => update((d) => void (d.fps = v));
  const job = useRef(null);
  const [fmt, setFmt] = useState(formats[0]?.id);
  const res = RES.some((x) => x.id === p.resolution) ? p.resolution : '1080';
  const setRes = (v) => update((d) => void (d.resolution = v));
  const [quality, setQuality] = useState('high');
  const [state, setState] = useState({ phase: 'setup', progress: 0, url: null, size: 0 });
  const dur = projectDuration(p);
  const T = tier();
  const close = () => {
    if (state.phase === 'rendering') return;
    if (state.url) URL.revokeObjectURL(state.url);
    setUI({ modal: null });
  };
  const [aw, ah] = ASPECTS[p.aspect];
  const r = RES.find((x) => x.id === res);
  const k = r.long / Math.max(aw, ah);
  const W = Math.round((aw * k) / 2) * 2;
  const H = Math.round((ah * k) / 2) * 2;
  const f = formats.find((x) => x.id === fmt);
  const baseName = (p.name || 'FLARE EDIT Export').replace(/[^\w\- ]+/g, '').trim() || 'FLARE EDIT Export';
  const fileName = `${baseName}.${state.ext || f?.ext || 'webm'}`;

  const start = async () => {
    if (!f) return;
    setState({ phase: 'rendering', progress: 0, label: 'Preparing…' });
    const onProgress = (pr, label) => setState((s) => ({ ...s, progress: pr, label: label || s.label }));
    try {
      let blob;
      let ext = f.ext;
      let info = null;
      if (offline) {
        job.current = { cancelled: false };
        const out = await exportProject({ width: W, height: H, fps, container: f.id, quality }, onProgress, job.current);
        blob = out.blob;
        ext = out.ext;
        info = out;
      } else {
        const bitrate = { draft: 4e6, high: 12e6, max: 28e6 }[quality] * (r.long / 1920);
        blob = await engine.exportVideo({ width: W, height: H, fps: 30, mimeType: f.mime, bitrate }, onProgress);
      }
      const url = URL.createObjectURL(blob);
      setState({ phase: 'done', progress: 1, url, size: blob.size, ext, info, blob });
      if (!share) {
        const a = document.createElement('a');
        a.href = url;
        a.download = `${baseName}.${ext}`;
        a.click();
      }
    } catch (e) {
      setState({ phase: e.message === 'cancelled' ? 'setup' : 'error', progress: 0, error: e.message });
    }
  };

  return (
    <Shell onClose={state.phase === 'rendering' ? null : close} wide>
      <div className="exp">
        <h3>{share ? 'Share video' : 'Export video'}</h3>
        {dur <= 0 ? (
          <p className="exp__note">Your timeline is empty — add some clips first.</p>
        ) : state.phase === 'rendering' ? (
          <div className="exp__progress">
            <div className="exp__bar">
              <span style={{ width: `${state.progress * 100}%` }} />
            </div>
            <div className="exp__meta">
              <span>
                {state.label || 'Exporting…'} {Math.round(state.progress * 100)}% · {formatTC(state.progress * dur)} / {formatTC(dur)}
              </span>
              <button className="mbtn" onClick={() => (offline ? job.current && (job.current.cancelled = true) : engine.cancelExport())}>
                Cancel
              </button>
            </div>
            <p className="exp__note">
              {offline
                ? 'Every frame is rendered exactly as in the preview — titles, effects, transitions and audio — so the video matches your timeline to the frame.'
                : 'FLARE EDIT renders in real time with full effects and audio — keep this tab open and visible.'}
            </p>
          </div>
        ) : state.phase === 'done' ? (
          <div className="exp__done">
            <span className="exp__check">✓</span>
            <strong>Export complete</strong>
            <span>
              {fileName} · {(state.size / 1048576).toFixed(1)} MB · {W}×{H}
              {state.info ? ` · ${formatTC(state.info.duration)} · ${state.info.frames} frames` : ''}
            </span>
            <video className="exp__preview" src={state.url} controls />
            <div className="upg__actions">
              {share && (
                <button
                  className="mbtn mbtn--primary"
                  onClick={async () => {
                    const file = new File([state.blob], fileName, { type: state.blob.type || 'video/mp4' });
                    try {
                      if (navigator.canShare?.({ files: [file] })) {
                        await navigator.share({ files: [file], title: p.name || 'FLARE EDIT video' });
                        setShareMsg('Shared.');
                      } else {
                        const a = document.createElement('a');
                        a.href = state.url;
                        a.download = fileName;
                        a.click();
                        setShareMsg('This browser can’t share files directly — the video was downloaded so you can send it.');
                      }
                    } catch (e) {
                      if (e?.name !== 'AbortError') setShareMsg(`Sharing failed: ${e.message}`);
                    }
                  }}
                >
                  Share…
                </button>
              )}
              <a className={`mbtn ${share ? '' : 'mbtn--primary'}`} href={state.url} download={fileName}>
                {share ? 'Download' : 'Download again'}
              </a>
              <button className="mbtn" onClick={close}>
                Back to editing
              </button>
            </div>
            {shareMsg && <p className="exp__note">{shareMsg}</p>}
          </div>
        ) : (
          <>
            {state.phase === 'error' && <p className="exp__err">Export failed: {state.error}</p>}
            <div className="exp__grid">
              <label>
                Format
                <select value={fmt} onChange={(e) => setFmt(e.target.value)}>
                  {formats.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Resolution
                <select
                  value={res}
                  onChange={(e) => {
                    const pick = RES.find((x) => x.id === e.target.value);
                    if (pick.tier > T && !requireFeature('export4k', `${pick.label} export`)) return;
                    setRes(pick.id);
                  }}
                >
                  {RES.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.label}
                      {x.tier > T ? ' 🔒 PRO' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Quality
                <select value={quality} onChange={(e) => setQuality(e.target.value)}>
                  <option value="draft">Draft (small file)</option>
                  <option value="high">High</option>
                  <option value="max">Maximum</option>
                </select>
              </label>
              <label>
                Frame rate
                <select disabled={!offline} value={offline ? fps : 30} onChange={(e) => setFps(Number(e.target.value))}>
                  {FPS_OPTIONS.map((v) => (
                    <option key={v} value={v}>
                      {v} fps
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="exp__summary">
              <span>{fileName}</span>
              <span>
                {W}×{H} · {formatTC(dur)} · {p.aspect}
              </span>
            </div>
            {!formats.length && <p className="exp__err">This browser can’t record video. Use Chrome, Edge or Firefox.</p>}
            <div className="upg__actions">
              <button className="mbtn mbtn--primary" onClick={start} disabled={!formats.length}>
                Export {res === '2160' ? '4K' : `${res}p`}
              </button>
              <button className="mbtn" onClick={close}>
                Cancel
              </button>
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const MOD = isMac ? '⌘' : 'Ctrl';

/** Every shortcut the editor actually handles (see useShortcuts in EditorApp.jsx), grouped Filmora-style. */
const SHORTCUT_GROUPS = [
  {
    id: 'play',
    title: 'Playback',
    icon: <path d="M5 3.5v9l7.5-4.5z" />,
    items: [
      [['Space'], 'Play / pause'],
      [['←'], 'Previous frame'],
      [['→'], 'Next frame'],
      [['Shift', '←'], 'Back 10 frames'],
      [['Shift', '→'], 'Forward 10 frames'],
      [['Home'], 'Go to start'],
      [['End'], 'Go to end'],
    ],
  },
  {
    id: 'edit',
    title: 'Editing',
    icon: <path d="M10.5 3.2 12.8 5.5 6 12.3H3.7V10zM3 14h10" />,
    items: [
      [['S'], 'Split at playhead'],
      [['Delete'], 'Delete selected clip'],
      [['Shift', 'Delete'], 'Ripple delete'],
      [[MOD, 'D'], 'Duplicate clip'],
      [[MOD, 'Z'], 'Undo'],
      [[MOD, 'Shift', 'Z'], 'Redo'],
      [[MOD, 'Y'], 'Redo'],
    ],
  },
  {
    id: 'timeline',
    title: 'Timeline',
    icon: (
      <>
        <rect x="2" y="3.5" width="12" height="3.5" rx="1" />
        <rect x="2" y="9" width="8" height="3.5" rx="1" />
      </>
    ),
    items: [
      [['M'], 'Add marker'],
      [['+'], 'Zoom in'],
      [['−'], 'Zoom out'],
      [['Esc'], 'Deselect / close'],
    ],
  },
  {
    id: 'view',
    title: 'View',
    icon: (
      <>
        <rect x="2" y="3" width="12" height="9" rx="1.5" />
        <path d="M6 14h4" />
      </>
    ),
    items: [
      [['F'], 'Full-screen preview'],
      [['Double-click'], 'Play / pause in the viewer'],
      [['?'], 'Show keyboard shortcuts'],
    ],
  },
];

function ShortcutsModal() {
  const close = () => setUI({ modal: null });
  return (
    <Shell onClose={close} wide>
      <div className="ksc">
        <header className="ksc__head">
          <span className="ksc__badge" aria-hidden="true">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
              <rect x="1.5" y="4" width="13" height="8.5" rx="1.6" />
              <path d="M4 6.6h.01M6.3 6.6h.01M8.6 6.6h.01M10.9 6.6h.01M4.6 9.8h6.8" />
            </svg>
          </span>
          <div>
            <h3>Keyboard shortcuts</h3>
            <p>Work faster in FLARE EDIT. Press <kbd>?</kbd> any time to open this panel.</p>
          </div>
        </header>
        <div className="ksc__grid">
          {SHORTCUT_GROUPS.map((g) => (
            <section key={g.id} className="ksc__group">
              <h4>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {g.icon}
                </svg>
                {g.title}
              </h4>
              <ul>
                {g.items.map(([keys, label]) => (
                  <li key={label + keys.join()}>
                    <span>{label}</span>
                    <span className="ksc__keys">
                      {keys.map((k, i) => (
                        <kbd key={i}>{k}</kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </Shell>
  );
}

export function Modals() {
  const modal = useUI((u) => u.modal);
  if (!modal) return null;
  if (modal.type === 'upgrade') return <UpgradeModal modal={modal} />;
  if (modal.type === 'export') return <ExportModal />;
  if (modal.type === 'shortcuts') return <ShortcutsModal />;
  if (modal.type === 'vfxpreview') return <VfxPreviewModal modal={modal} />;
  if (modal.type === 'fxpreview') return modal.kind === 'title' ? <TitlePreviewModal modal={modal} /> : modal.kind === 'split' ? <SplitPreviewModal modal={modal} /> : <FxPreviewModal modal={modal} />;
  return null;
}

/** Tone from the message: errors, removals, additions/changes, or plain info. */
function toneOf(t) {
  if (t.kind === 'error') return 'error';
  const text = `${t.title} ${t.detail || ''}`;
  if (/\b(delet|remov|cleared|emptied)/i.test(t.title)) return 'remove';
  if (/\b(added|pasted|copied|detached|applied|renamed|saved|created|exported|arranged|restored|duplicated|split|ready|done)\b/i.test(text)) return 'success';
  return 'info';
}
const TOAST_ICON = {
  success: <path d="M3.5 8.4 6.6 11.4 12.5 5" />,
  remove: <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5a1 1 0 0 0 1 .9h3.6a1 1 0 0 0 1-.9l.7-8.5" />,
  error: <path d="M8 4.5v4.2M8 11.3v.1M8 1.8l6.4 11.4H1.6z" />,
  info: <path d="M8 7.3v4.2M8 4.6v.1M8 14.2A6.2 6.2 0 1 0 8 1.8a6.2 6.2 0 0 0 0 12.4z" />,
};

/** Premium FLARE EDIT toast: tone icon · title / detail · optional action · close · countdown line. */
function Toast({ t }) {
  const tone = toneOf(t);
  return (
    <div className={`lzt lzt--${tone}`} key={t.key} role={tone === 'error' ? 'alert' : 'status'} aria-live="polite" style={{ '--dur': `${t.duration || 3600}ms` }}>
      <span className="lzt__icon" aria-hidden="true">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {TOAST_ICON[tone]}
        </svg>
      </span>
      <div className="lzt__text">
        <strong>{t.title}</strong>
        {t.detail && <span>{t.detail}</span>}
      </div>
      {t.action && (
        <button
          type="button"
          className="lzt__action"
          onClick={() => {
            t.action.run();
            dismissToast();
          }}
        >
          {t.action.label}
        </button>
      )}
      <button type="button" className="lzt__x" onClick={dismissToast} aria-label="Dismiss notification">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
        </svg>
      </button>
      <i className="lzt__timer" aria-hidden="true" />
    </div>
  );
}

export function Toasts() {
  const t = useUI((u) => u.toast);
  const busy = useUI((u) => u.busy);
  return (
    <>
      {busy && (
        <div className="busy">
          <span className="busy__spin" />
          <div>
            <strong>{busy.label}</strong>
            {busy.progress != null && (
              <span className="busy__bar">
                <i style={{ width: `${Math.round(busy.progress * 100)}%` }} />
              </span>
            )}
          </div>
        </div>
      )}
      {t && <Toast key={t.key} t={t} />}
    </>
  );
}

export { FEATURE_TIER };
