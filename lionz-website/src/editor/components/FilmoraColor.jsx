/*
 * Filmora-style Inspector controls: the Color tab (Color + Light) and the shared
 * slider row used across the Inspector. Every control is live: values drive the
 * renderer's grade filter (engine/colorgrade.js), section checkboxes switch the
 * section off in the render, ◇ adds/removes a keyframe at the playhead.
 */
import { useState } from 'react';
import { checkpoint, toast } from '../store.js';
import { setClip, toggleKeyframe, setColorValue } from '../actions.js';
import { engine, kfValue } from '../engine/engine.js';
import { balanceFor } from '../engine/colorgrade.js';
import { useTime } from '../timeStore.js';
import { Check, Diamond } from './InspectorRef.jsx';

const live = { history: false };

/** Collapsible section: checkbox · title · chevron (Filmora layout). */
export function FSection({ title, on, onToggle, right, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`fz-sec ${on === false ? 'is-off' : ''}`}>
      <header className="fz-sec__head">
        {on !== undefined && <Check on={on} onChange={onToggle} label={`${title} on/off`} />}
        <button type="button" className="fz-sec__title" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {title}
          <svg className={`fz-sec__chev ${open ? 'is-open' : ''}`} viewBox="0 0 12 12" aria-hidden="true">
            <path d="M3 7.5 6 4.5 9 7.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className="fz-sec__right">{right}</span>
      </header>
      {open && <div className="fz-sec__body">{children}</div>}
    </section>
  );
}

/** One slider row: label · slider · value · ◇. `track` = CSS background for the slider track. */
export function FRow({ label, value, min, max, step = 0.01, onChange, display, track, kf, kfOn, disabled }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className={`fz-row ${disabled ? 'is-disabled' : ''}`}>
      <span className="fz-row__lab">{label}</span>
      <input
        className={`fz-range ${track ? 'has-track' : ''}`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={{ '--pct': `${pct}%`, ...(track ? { '--track': track } : {}) }}
        onPointerDown={() => checkpoint()}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onDoubleClick={() => onChange(min < 0 ? 0 : min)}
        aria-label={label}
      />
      <span className="fz-row__val">{display ?? value.toFixed(2)}</span>
      {kf !== undefined ? <Diamond active={kfOn} onClick={kf} disabled={disabled} /> : <span className="fz-row__pad" />}
    </div>
  );
}

const SPECTRUM = 'linear-gradient(90deg,#ff3b3b,#ffb400,#f3ff3d,#33e06b,#2bd2ff,#3d6bff,#b54dff,#ff3dbb)';
const COLOR_ROWS = [
  ['temperature', 'Temperature', 'linear-gradient(90deg,#2b8bff,#9aa3ad 50%,#ff8a1f)'],
  ['tint', 'Tint', 'linear-gradient(90deg,#2fd35a,#9aa3ad 50%,#b54dff)'],
  ['vibrance', 'Vibrance', SPECTRUM],
  ['saturation', 'Saturation', SPECTRUM],
];
const LIGHT_ROWS = [
  ['exposure', 'Exposure', 'linear-gradient(90deg,#3a3d44,#e9eaee)'],
  ['brightness', 'Brightness', 'linear-gradient(90deg,#3a3d44,#e9eaee)'],
  ['contrast', 'Contrast', 'linear-gradient(90deg,#3a3d44,#e9eaee)'],
  ['highlight', 'Highlight', 'linear-gradient(90deg,#5a5d64,#f3f4f6)'],
  ['shadow', 'Shadow', 'linear-gradient(90deg,#15161a,#8e9199)'],
  ['white', 'White', 'linear-gradient(90deg,#6d7078,#ffffff)'],
  ['black', 'Black', 'linear-gradient(90deg,#000000,#6d7078)'],
];

/** Average colour of the clip's current frame (for Auto white balance). */
function frameAverage() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 36;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(engine.canvas, 0, 0, 64, 36);
  const d = g.getImageData(0, 0, 64, 36).data;
  let r = 0;
  let gg = 0;
  let b = 0;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
    if (l < 18 || l > 242) continue; // ignore clipped pixels
    r += d[i];
    gg += d[i + 1];
    b += d[i + 2];
    n++;
  }
  return n ? [r / n, gg / n, b / n] : null;
}

export function ColorInspector({ clip }) {
  const t = useTime() - clip.start;
  const col = clip.color || {};
  const kf = clip.keyframes || {};
  const off = clip.off || {};
  const val = (k) => kfValue(kf[`color.${k}`], t, col[k] ?? 0);
  const kfOn = (k) => (kf[`color.${k}`] || []).some((f) => Math.abs(f.t - t) < 0.05);
  const setOff = (k, on) => setClip(clip.id, (c) => void (c.off = { ...(c.off || {}), [k]: !on }));
  const applyBalance = (rgb, how) => {
    const { temperature, tint } = balanceFor(...rgb);
    // the measured frame already includes the current balance: correct relative to it
    setClip(clip.id, (c) => {
      c.color = { ...(c.color || {}), temperature: Math.max(-1, Math.min(1, (c.color?.temperature || 0) + temperature)), tint: Math.max(-1, Math.min(1, (c.color?.tint || 0) + tint)) };
      c.off = { ...(c.off || {}), color: false };
    });
    toast('White balance set', how);
  };
  const auto = () => {
    engine.draw();
    const avg = frameAverage();
    if (!avg) return toast('Nothing to balance here', 'Move the playhead over a well-lit part of the clip.');
    applyBalance(avg, 'Neutralised the colour cast of the current frame.');
  };
  const pick = async () => {
    if (!('EyeDropper' in window)) return toast('Eyedropper not supported', 'Use Chrome or Edge, or press Auto.', 'error');
    try {
      const { sRGBHex } = await new window.EyeDropper().open();
      const h = sRGBHex.replace('#', '');
      applyBalance([0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), `Made ${sRGBHex} neutral grey.`);
    } catch {
      /* cancelled */
    }
  };
  const resetAll = () =>
    setClip(clip.id, (c) => {
      c.color = { hue: c.color?.hue || 0, vignette: c.color?.vignette || 0 };
      for (const k of Object.keys(c.keyframes || {})) if (k.startsWith('color.')) delete c.keyframes[k];
    });
  const row = ([k, label, track], section) => (
    <FRow
      key={k}
      label={label}
      value={val(k)}
      min={-1}
      max={1}
      step={0.01}
      track={track}
      display={(val(k) * 100).toFixed(2)}
      disabled={off[section]}
      onChange={(v) => setColorValue(clip.id, k, v, live)}
      kf={() => toggleKeyframe(clip.id, `color.${k}`)}
      kfOn={kfOn(k)}
    />
  );
  return (
    <div className="fz">
      <FSection title="Color" on={!off.color} onToggle={(on) => setOff('color', on)}>
        <div className="fz-row fz-row--wb">
          <span className="fz-row__lab">Auto White Balance</span>
          <button type="button" className="fz-btn" onClick={auto} disabled={off.color}>
            Auto
          </button>
          <button type="button" className="fz-icon" onClick={pick} disabled={off.color} title="Pick something that should be neutral grey" aria-label="White balance eyedropper">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="m10.2 2.6 3.2 3.2-1.4 1.4-3.2-3.2zM8.8 4 3 9.8 2.4 13.6 6.2 13l5.8-5.8" />
            </svg>
          </button>
        </div>
        {COLOR_ROWS.map((r) => row(r, 'color'))}
      </FSection>
      <FSection title="Light" on={!off.light} onToggle={(on) => setOff('light', on)}>
        {LIGHT_ROWS.map((r) => row(r, 'light'))}
      </FSection>
      <FSection title="Hue & vignette" defaultOpen={false}>
        <FRow label="Hue" value={col.hue || 0} min={-180} max={180} step={1} display={`${Math.round(col.hue || 0)}°`} onChange={(v) => setClip(clip.id, (c) => void (c.color = { ...(c.color || {}), hue: v }), live)} />
        <FRow label="Vignette" value={col.vignette || 0} min={0} max={1} display={((col.vignette || 0) * 100).toFixed(2)} onChange={(v) => setClip(clip.id, (c) => void (c.color = { ...(c.color || {}), vignette: v }), live)} />
      </FSection>
      <button type="button" className="fz-reset" onClick={resetAll}>
        Reset colour
      </button>
    </div>
  );
}
