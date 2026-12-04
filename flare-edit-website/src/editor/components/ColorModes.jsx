/*
 * Inspector › Color: Basic · HSL · Curves · Color Wheels · HDR.
 * Basic is the existing Color + Light grade; the other modes write clip.grade, which the renderer
 * applies in one GPU pass (engine/gradegl.js) in the preview and in the export.
 */
import { useRef, useState } from 'react';
import { useUI, setUI, checkpoint } from '../store.js';
import { setClip } from '../actions.js';
import { ColorInspector, FSection, FRow } from './FilmoraColor.jsx';
import { HSL_BANDS, WHEELS, HDR_ROWS, curveTable } from '../engine/gradegl.js';

const live = { history: false };
const MODES = [
  ['basic', 'Basic'],
  ['hsl', 'HSL'],
  ['curves', 'Curves'],
  ['wheels', 'Color Wheels'],
  ['hdr', 'HDR'],
];

/** Write one part of clip.grade. */
const setGrade = (clipId, fn, opts) =>
  setClip(
    clipId,
    (c) => {
      c.grade = structuredClone(c.grade || {});
      fn(c.grade);
    },
    opts,
  );

export default function ColorModes({ clip }) {
  const mode = useUI((u) => u.colorMode) || 'basic';
  const g = clip.grade || {};
  const used = {
    hsl: !!g.hsl && Object.values(g.hsl).some((v) => v?.some((x) => Math.abs(x) > 1e-4)),
    curves: !!g.curves && Object.values(g.curves).some((p) => p?.some(([x, y]) => Math.abs(x - y) > 1e-3)),
    wheels: !!g.wheels && Object.values(g.wheels).some((v) => v?.some((x) => Math.abs(x) > 1e-4)),
    hdr: !!g.hdr && Object.values(g.hdr).some((x) => Math.abs(x) > 1e-4),
  };
  return (
    <div className="cmode">
      <div className="cmode__tabs" role="tablist" aria-label="Colour adjustment mode">
        {MODES.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={mode === id} className={mode === id ? 'is-on' : ''} onClick={() => setUI({ colorMode: id })}>
            {label}
            {used[id] && <i className="cmode__dot" aria-hidden="true" />}
          </button>
        ))}
      </div>
      {mode === 'basic' && <ColorInspector clip={clip} />}
      {mode === 'hsl' && <HslMode clip={clip} />}
      {mode === 'curves' && <CurvesMode clip={clip} />}
      {mode === 'wheels' && <WheelsMode clip={clip} />}
      {mode === 'hdr' && <HdrMode clip={clip} />}
    </div>
  );
}

function ResetBtn({ onClick, label }) {
  return (
    <button type="button" className="fz-reset" onClick={onClick}>
      {label}
    </button>
  );
}

/* ---------------- HSL ---------------- */
function HslMode({ clip }) {
  const [band, setBand] = useState('red');
  const v = clip.grade?.hsl?.[band] || [0, 0, 0];
  const b = HSL_BANDS.find((x) => x[0] === band);
  const set = (i, val) =>
    setGrade(
      clip.id,
      (g) => {
        g.hsl ||= {};
        const cur = g.hsl[band] || [0, 0, 0];
        cur[i] = val;
        g.hsl[band] = cur;
      },
      live,
    );
  const hueTrack = `linear-gradient(90deg, hsl(${b[2] - 30} 90% 55%), ${b[3]}, hsl(${b[2] + 30} 90% 55%))`;
  return (
    <div className="fz">
      <FSection title="HSL">
        <div className="cmode-swatches" role="radiogroup" aria-label="Colour band">
          {HSL_BANDS.map(([id, label, , col]) => {
            const on = (clip.grade?.hsl?.[id] || []).some((x) => Math.abs(x) > 1e-4);
            return (
              <button key={id} type="button" role="radio" aria-checked={band === id} title={label} aria-label={label} className={`cmode-sw ${band === id ? 'is-on' : ''} ${on ? 'is-used' : ''}`} style={{ '--sw': col }} onClick={() => setBand(id)} />
            );
          })}
        </div>
        <FRow label="Hue" value={v[0]} min={-1} max={1} track={hueTrack} display={`${Math.round(v[0] * 30)}°`} onChange={(x) => set(0, x)} />
        <FRow label="Saturation" value={v[1]} min={-1} max={1} track={`linear-gradient(90deg,#8a8c8f,${b[3]})`} display={(v[1] * 100).toFixed(0)} onChange={(x) => set(1, x)} />
        <FRow label="Luminance" value={v[2]} min={-1} max={1} track={`linear-gradient(90deg,#000,${b[3]},#fff)`} display={(v[2] * 100).toFixed(0)} onChange={(x) => set(2, x)} />
      </FSection>
      <ResetBtn label={`Reset ${b[1]}`} onClick={() => setGrade(clip.id, (g) => g.hsl && delete g.hsl[band])} />
      <ResetBtn label="Reset HSL" onClick={() => setGrade(clip.id, (g) => delete g.hsl)} />
    </div>
  );
}

/* ---------------- Curves ---------------- */
const CH = [
  ['m', 'Master', '#e9eaee'],
  ['r', 'Red', '#ff4d4d'],
  ['g', 'Green', '#3ddc5a'],
  ['b', 'Blue', '#4d7dff'],
];
const DEF = [
  [0, 0],
  [1, 1],
];
function CurvesMode({ clip }) {
  const [ch, setCh] = useState('m');
  const svg = useRef(null);
  const pts = clip.grade?.curves?.[ch] || DEF;
  const S = 220;
  const col = CH.find((c) => c[0] === ch)[2];
  const toXY = (e) => {
    const r = svg.current.getBoundingClientRect();
    return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height))];
  };
  const write = (list, opts) => setGrade(clip.id, (g) => ((g.curves ||= {}), (g.curves[ch] = list)), opts);
  const drag = (i, e) => {
    e.preventDefault();
    e.stopPropagation();
    checkpoint();
    const start = pts.map((p) => [...p]);
    const move = (ev) => {
      const [x, y] = toXY(ev);
      const list = start.map((p) => [...p]);
      const lo = i === 0 ? 0 : list[i - 1][0] + 0.01;
      const hi = i === list.length - 1 ? 1 : list[i + 1][0] - 0.01;
      list[i] = [i === 0 ? 0 : i === list.length - 1 ? 1 : Math.max(lo, Math.min(hi, x)), y];
      write(list, live);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const add = (e) => {
    const [x] = toXY(e);
    if (pts.some((p) => Math.abs(p[0] - x) < 0.04)) return;
    const y = curveTable(pts)[Math.round(x * 255)];
    const list = [...pts.map((p) => [...p]), [x, y]].sort((a, b) => a[0] - b[0]);
    write(list);
  };
  const remove = (i) => {
    if (i === 0 || i === pts.length - 1) return;
    write(pts.filter((_, k) => k !== i));
  };
  const tab = curveTable(pts);
  const path = Array.from({ length: 65 }, (_, k) => {
    const x = k / 64;
    return `${k ? 'L' : 'M'}${(x * S).toFixed(1)},${((1 - tab[Math.round(x * 255)]) * S).toFixed(1)}`;
  }).join(' ');
  return (
    <div className="fz">
      <FSection title="Curves">
        <div className="cmode-chs" role="radiogroup" aria-label="Curve channel">
          {CH.map(([id, label, c]) => (
            <button key={id} type="button" role="radio" aria-checked={ch === id} className={ch === id ? 'is-on' : ''} style={{ '--ch': c }} onClick={() => setCh(id)}>
              {label}
            </button>
          ))}
        </div>
        <svg ref={svg} className="cmode-curve" viewBox={`0 0 ${S} ${S}`} onPointerDown={add} role="img" aria-label={`${CH.find((c) => c[0] === ch)[1]} curve — click to add a point, drag to shape, double-click a point to remove it`}>
          {[0.25, 0.5, 0.75].map((f) => (
            <g key={f} className="cmode-curve__grid">
              <line x1={f * S} y1="0" x2={f * S} y2={S} />
              <line x1="0" y1={f * S} x2={S} y2={f * S} />
            </g>
          ))}
          <line className="cmode-curve__diag" x1="0" y1={S} x2={S} y2="0" />
          <path d={path} fill="none" stroke={col} strokeWidth="2" />
          {pts.map(([x, y], i) => (
            <circle key={i} cx={x * S} cy={(1 - y) * S} r="5.5" className="cmode-curve__pt" style={{ stroke: col }} onPointerDown={(e) => drag(i, e)} onDoubleClick={(e) => (e.stopPropagation(), remove(i))} />
          ))}
        </svg>
        <p className="cmode-hint">Click the curve to add a point · drag points to shape · double-click a point to remove it.</p>
      </FSection>
      <ResetBtn label={`Reset ${CH.find((c) => c[0] === ch)[1]}`} onClick={() => setGrade(clip.id, (g) => g.curves && delete g.curves[ch])} />
      <ResetBtn label="Reset curves" onClick={() => setGrade(clip.id, (g) => delete g.curves)} />
    </div>
  );
}

/* ---------------- Color wheels ---------------- */
function Wheel({ value, onChange, label }) {
  const ref = useRef(null);
  const [x = 0, y = 0] = value || [];
  const set = (e, opts) => {
    const r = ref.current.getBoundingClientRect();
    let nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    let ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    const d = Math.hypot(nx, ny);
    if (d > 1) {
      nx /= d;
      ny /= d;
    }
    onChange([+nx.toFixed(3), +ny.toFixed(3)], opts);
  };
  const down = (e) => {
    e.preventDefault();
    checkpoint();
    set(e, live);
    const move = (ev) => set(ev, live);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <div ref={ref} className="cmode-wheel" onPointerDown={down} onDoubleClick={() => onChange([0, 0])} role="slider" aria-label={`${label} colour`} aria-valuetext={`${Math.round(Math.hypot(x, y) * 100)}%`} title="Drag to tint · double-click to reset">
      <span className="cmode-wheel__puck" style={{ left: `${(x + 1) * 50}%`, top: `${(y + 1) * 50}%` }} />
    </div>
  );
}
function WheelsMode({ clip }) {
  const w = clip.grade?.wheels || {};
  const set = (id, i, v, opts) =>
    setGrade(
      clip.id,
      (g) => {
        g.wheels ||= {};
        const cur = g.wheels[id] || [0, 0, 0];
        if (i === 'xy') {
          cur[0] = v[0];
          cur[1] = v[1];
        } else cur[2] = v;
        g.wheels[id] = cur;
      },
      opts,
    );
  return (
    <div className="fz">
      <FSection title="Color Wheels">
        <div className="cmode-wheels">
          {WHEELS.map(([id, label]) => {
            const v = w[id] || [0, 0, 0];
            return (
              <div key={id} className="cmode-wheelbox">
                <span className="cmode-wheelbox__lab">{label}</span>
                <Wheel value={v} label={label} onChange={(xy, opts) => set(id, 'xy', xy, opts)} />
                <input
                  className="fz-range cmode-wheelbox__lum"
                  type="range"
                  min={-1}
                  max={1}
                  step={0.01}
                  value={v[2] || 0}
                  style={{ '--pct': `${((v[2] || 0) + 1) * 50}%` }}
                  onPointerDown={() => checkpoint()}
                  onChange={(e) => set(id, 2, parseFloat(e.target.value), live)}
                  onDoubleClick={() => set(id, 2, 0)}
                  aria-label={`${label} brightness`}
                />
              </div>
            );
          })}
        </div>
      </FSection>
      <ResetBtn label="Reset wheels" onClick={() => setGrade(clip.id, (g) => delete g.wheels)} />
    </div>
  );
}

/* ---------------- HDR ---------------- */
function HdrMode({ clip }) {
  const h = clip.grade?.hdr || {};
  return (
    <div className="fz">
      <FSection title="HDR">
        {HDR_ROWS.map(([k, label, min, max]) => (
          <FRow key={k} label={label} value={h[k] || 0} min={min} max={max} display={((h[k] || 0) * 100).toFixed(0)} onChange={(v) => setGrade(clip.id, (g) => ((g.hdr ||= {}), (g.hdr[k] = v)), live)} />
        ))}
      </FSection>
      <ResetBtn label="Reset HDR" onClick={() => setGrade(clip.id, (g) => delete g.hdr)} />
    </div>
  );
}
