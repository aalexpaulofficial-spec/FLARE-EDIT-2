import { useEffect, useRef } from 'react';
import { checkpoint, useUI } from '../store.js';
import { editionByTier, editionById } from '../features.js';
import { gradient } from '../../lib/color.js';

export function TierBadge({ tier }) {
  const e = editionByTier(tier);
  if (!e || tier <= 1) return null;
  return (
    <span className="tier-badge" style={{ background: gradient(e.colors, '90deg') }} title={`${e.name} (${e.v}) feature`}>
      {e.short}
    </span>
  );
}

export function LockedBadge({ tier }) {
  const e = editionByTier(tier);
  return (
    <span className="locked-badge" title={`Switch to ${e.name} (free) to use this`}>
      <svg width="9" height="9" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M4 7V5a4 4 0 0 1 8 0v2M3 7h10v7H3z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
      {e.short}
    </span>
  );
}

/** Plan tag on a library card: PLUS / PRO / ULTRA, with a lock when the active plan doesn't include it. */
export function PlanTag({ tier: need }) {
  const cur = useUI((u) => editionById(u.version).tier);
  const e = editionByTier(need);
  if (!e || need <= 1) return null;
  const locked = need > cur;
  return (
    <span className={`plan-tag plan-tag--${e.id} ${locked ? 'is-locked' : ''}`} title={locked ? `LOCKED — included with ${e.name}` : `${e.name} item`}>
      {locked && (
        <svg width="9" height="9" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M4 7V5a4 4 0 0 1 8 0v2M3 7h10v7H3z" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
        </svg>
      )}
      {e.short}
    </span>
  );
}

export function Section({ title, right, children, locked, tier, className = '' }) {
  return (
    <section className={`insp-sec ${locked ? 'is-locked' : ''} ${className}`}>
      <header className="insp-sec__head">
        <span>{title}</span>
        {locked ? <LockedBadge tier={tier} /> : right}
      </header>
      {children}
    </section>
  );
}

/** Range slider. Pushes one undo checkpoint per drag, then updates live without history. */
export function Slider({ label, value, min = 0, max = 1, step = 0.01, onChange, format = (v) => v.toFixed(2), kf, kfActive, disabled }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className={`slider ${disabled ? 'is-disabled' : ''}`}>
      <span className="slider__row">
        <span className="slider__label">
          {kf && (
            <button type="button" className={`kf-btn ${kfActive ? 'is-on' : ''}`} onClick={kf} title="Add / remove keyframe at playhead">
              ◆
            </button>
          )}
          <span className="slider__name">{label}</span>
        </span>
        <span className="slider__val">{format(value)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={{ '--pct': `${pct}%` }}
        onPointerDown={() => checkpoint()}
        onKeyDown={(e) => e.key.startsWith('Arrow') && checkpoint()}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </label>
  );
}

/**
 * Increase / decrease buttons for a number field: click = one step, press and hold = repeat,
 * Shift = 10 steps. `onStep(dir)` gets +1 or -1 (times 10 with Shift); the first press saves an undo point.
 */
export function Stepper({ onStep, disabled, label = 'value' }) {
  const ref = useRef(onStep);
  ref.current = onStep;
  const timer = useRef(null);
  const stop = () => {
    clearTimeout(timer.current);
    clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);
  const start = (dir) => (e) => {
    if (disabled || e.button > 0) return;
    e.preventDefault();
    checkpoint();
    const d = e.shiftKey ? dir * 10 : dir;
    ref.current(d);
    stop();
    timer.current = setTimeout(() => (timer.current = setInterval(() => ref.current(d), 55)), 380);
  };
  const key = (dir) => (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    checkpoint();
    ref.current(e.shiftKey ? dir * 10 : dir);
  };
  return (
    <span className={`num-step ${disabled ? 'is-disabled' : ''}`}>
      <button type="button" tabIndex={-1} aria-label={`Increase ${label}`} title="Increase (Shift = ×10)" disabled={disabled} onPointerDown={start(1)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onKeyDown={key(1)}>
        <svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1.5 5 5 1.5 8.5 5" /></svg>
      </button>
      <button type="button" tabIndex={-1} aria-label={`Decrease ${label}`} title="Decrease (Shift = ×10)" disabled={disabled} onPointerDown={start(-1)} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onKeyDown={key(-1)}>
        <svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1.5 1 5 4.5 8.5 1" /></svg>
      </button>
    </span>
  );
}

export function Toggle({ on, onChange, label, disabled }) {
  return (
    <button type="button" className={`toggle-row ${disabled ? 'is-disabled' : ''}`} onClick={() => !disabled && onChange(!on)} aria-pressed={on}>
      <span>{label}</span>
      <span className={`toggle ${on ? 'is-on' : ''}`} />
    </button>
  );
}

export function Seg({ options, value, onChange }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.value} type="button" className={o.value === value ? 'is-active' : ''} onClick={() => onChange(o.value)} disabled={o.disabled}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Resizable side panels                                               */
/* ------------------------------------------------------------------ */
const PANEL = {
  left: { cssVar: '--left-w', def: 248, min: 200, max: 560, key: 'flare.leftW2' },
  right: { cssVar: '--right-w', def: 300, min: 240, max: 520, key: 'flare.rightW3' },
};
const VIEWER_MIN = 360; // the Timeline Viewer always keeps at least this much room

function applyWidth(side, w) {
  const app = document.querySelector('.ed-app');
  if (!app) return;
  app.style.setProperty(PANEL[side].cssVar, `${Math.round(w)}px`);
}

/** Restore saved panel widths (called once on start). */
export function restorePanelWidths() {
  for (const side of ['left', 'right']) {
    const v = parseFloat(localStorage.getItem(PANEL[side].key));
    if (Number.isFinite(v)) applyWidth(side, v);
  }
}

/** Drag handle on a panel edge. `side` = which panel it resizes. Double-click resets. */
export function PanelResizer({ side }) {
  const cfg = PANEL[side];
  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const panel = e.currentTarget.parentElement;
    const startW = panel.getBoundingClientRect().width;
    const sx = e.clientX;
    // The editor is one CSS grid (.ed-main is display:contents), so measure the app itself.
    const app = document.querySelector('.ed-app');
    const other = document.querySelector(side === 'left' ? '.inspector' : '.toolpanel');
    const rail = document.querySelector('.rail');
    const fixed = (other?.offsetParent ? other.getBoundingClientRect().width : 0) + (rail?.getBoundingClientRect().width || 0);
    const max = Math.max(cfg.min, Math.min(cfg.max, (app?.getBoundingClientRect().width || window.innerWidth) - fixed - VIEWER_MIN));
    let w = startW;
    const move = (ev) => {
      const dx = ev.clientX - sx;
      w = Math.max(cfg.min, Math.min(max, startW + (side === 'left' ? dx : -dx)));
      applyWidth(side, w);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('is-col-resizing');
      localStorage.setItem(cfg.key, String(Math.round(w)));
      window.dispatchEvent(new Event('resize')); // let the viewer / timeline re-measure
    };
    document.body.classList.add('is-col-resizing');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const reset = () => {
    applyWidth(side, cfg.def);
    localStorage.removeItem(cfg.key);
    window.dispatchEvent(new Event('resize'));
  };
  return (
    <div
      className={`panel-resizer panel-resizer--${side}`}
      onPointerDown={onPointerDown}
      onDoubleClick={reset}
      role="separator"
      aria-orientation="vertical"
      aria-label={side === 'left' ? 'Resize tools panel' : 'Resize inspector'}
      title="Drag to resize · double-click to reset"
    />
  );
}

export function Empty({ icon, title, children }) {
  return (
    <div className="empty">
      {icon && <div className="empty__icon">{icon}</div>}
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}
