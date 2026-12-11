/**
 * Keyframe panel (Filmora-style): opens under a clip's track from the ◆ button on the clip.
 * One row of diamonds per animated property, grouped (Transform · Color · Audio · Chroma Key), and a
 * curve graph for the chosen property: drag a point up/down to change its value, sideways to move it in
 * time, double-click the graph to add a keyframe, and pick the curve with the preset buttons.
 */
import { useRef } from 'react';
import { useProject, useUI, setUI, getProject, checkpoint, clipDuration } from '../store.js';
import { useTime } from '../timeStore.js';
import { engine } from '../engine/engine.js';
import { kfValue } from '../engine/keyframes.js';
import { setClip, toggleKeyframe } from '../actions.js';

const EPS = 0.02;
const GROUPS = [
  ['color.', 'Color'],
  ['audio.', 'Audio'],
  ['chroma.', 'Chroma Key'],
  ['', 'Transform'],
];
const NAMES = { x: 'Position X', y: 'Position Y', scale: 'Scale', sx: 'Width', sy: 'Height', rotation: 'Rotate', opacity: 'Opacity', volume: 'Volume', pan: 'Pan' };
const prettify = (k) => NAMES[k] || k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
export const propLabel = (prop) => prettify(prop.includes('.') ? prop.split('.')[1] : prop);
const groupOf = (prop) => GROUPS.find(([pre]) => (pre ? prop.startsWith(pre) : true))[1];

export const CURVES = [
  ['linear', 'Linear', <path d="M2.5 13.5 13.5 2.5" />],
  ['curve', 'Curve', <path d="M2.5 13.5C8 13.5 8 2.5 13.5 2.5" />],
  ['smooth', 'Continuous Curve', <path d="M2 12c2.5 0 3-6 6-6s3.5 6 6 6" />],
  ['hold', 'Freeze', <path d="M2.5 12.5h7v-9h4" />],
  ['in', 'Ease In', <path d="M2.5 13.5C10 13.5 13.5 8 13.5 2.5" />],
  ['out', 'Ease Out', <path d="M2.5 13.5C2.5 8 6 2.5 13.5 2.5" />],
];

export const GRAPH_H = 118;
const ROW_H = 24;
const GROUP_H = 26;
const BAR_H = 34;

/** Animated properties of a clip, grouped in display order. */
const TRANSFORM = ['x', 'y', 'scale', 'rotation', 'opacity']; // always listed, like Filmora — animated or not

export function kfProps(clip) {
  const animated = Object.entries(clip?.keyframes || {})
    .filter(([, a]) => a?.length)
    .map(([k]) => k);
  const props = [...TRANSFORM, ...animated.filter((k) => !TRANSFORM.includes(k))];
  const groups = [];
  for (const [, name] of GROUPS) {
    const list = props.filter((p) => groupOf(p) === name);
    if (list.length) groups.push([name, list]);
  }
  return groups.reverse(); // Transform first
}

/** Height of the panel row for a clip (used by the timeline row). */
export function kfPanelHeight(clip) {
  const g = kfProps(clip);
  const rows = g.reduce((n, [, l]) => n + l.length, 0);
  return g.length * GROUP_H + rows * ROW_H + BAR_H + GRAPH_H + 10;
}

/** Left column: group titles and property names, lined up with the diamond rows. */
export function KeyframeHead({ clip }) {
  const sel = useUI((u) => u.kfProp);
  const groups = kfProps(clip);
  const all = groups.flatMap(([, l]) => l);
  const active = all.includes(sel) ? sel : firstAnimated(clip, all);
  return (
    <div className="kfp-head">
      {groups.map(([name, list]) => (
        <div key={name}>
          <div className="kfp-head__group">{name}</div>
          {list.map((p) => (
            <button key={p} type="button" className={`kfp-head__prop ${p === active ? 'is-on' : ''}`} onClick={() => setUI({ kfProp: p })}>
              {propLabel(p)}
            </button>
          ))}
        </div>
      ))}
      <div className="kfp-head__graph">Curve</div>
    </div>
  );
}

/** The property shown in the graph by default: the first one that has keyframes. */
const firstAnimated = (clip, all) => all.find((p) => clip.keyframes?.[p]?.length) || all[0];

/** Current (un-animated) value of a property, for the flat line of a property without keyframes. */
function baseValue(clip, prop) {
  if (prop.startsWith('color.')) return clip.color?.[prop.slice(6)] ?? 0;
  if (prop.startsWith('audio.')) return clip[prop.slice(6)] ?? (prop === 'audio.volume' ? 1 : 0);
  if (prop.startsWith('chroma.')) return clip.chroma?.[prop.slice(7)] ?? 0;
  return clip.transform?.[prop] ?? (prop === 'scale' || prop === 'opacity' ? 1 : 0);
}

export default function KeyframePanel({ clipId, zoom }) {
  const clip = useProject((p) => p.clips.find((c) => c.id === clipId));
  const sel = useUI((u) => u.kfProp);
  const t = useTime();
  const svg = useRef(null);
  if (!clip) return null;
  const groups = kfProps(clip);
  if (!groups.length) return null;
  const all = groups.flatMap(([, l]) => l);
  const prop = all.includes(sel) ? sel : firstAnimated(clip, all);
  const frames = clip.keyframes?.[prop] || [];
  const base = baseValue(clip, prop);
  const dur = clipDuration(clip);
  const W = Math.max(40, dur * zoom);
  const local = t - clip.start;
  const atHead = frames.findIndex((f) => Math.abs(f.t - local) < EPS);

  // value range of the graph, padded so points never touch the edges
  const sample = [];
  const N = Math.max(24, Math.min(400, Math.round(W / 3)));
  for (let i = 0; i <= N; i++) sample.push(kfValue(frames, (i / N) * dur, frames[0]?.v ?? base));
  let lo = Math.min(...sample, ...frames.map((f) => f.v));
  let hi = Math.max(...sample, ...frames.map((f) => f.v));
  if (hi - lo < 1e-6) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.14;
  lo -= pad;
  hi += pad;
  const PAD_Y = 8;
  const y = (v) => PAD_Y + (1 - (v - lo) / (hi - lo)) * (GRAPH_H - PAD_Y * 2);
  const vOf = (py) => lo + (1 - (py - PAD_Y) / (GRAPH_H - PAD_Y * 2)) * (hi - lo);
  const x = (tt) => (tt / dur) * W;
  const path = sample.map((v, i) => `${i ? 'L' : 'M'}${((i / N) * W).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const fmt = (v) => {
    const a = Math.abs(hi - lo);
    return a < 3 ? v.toFixed(2) : a < 30 ? v.toFixed(1) : Math.round(v).toString();
  };

  const seekTo = (tt) => engine.seek(clip.start + Math.min(dur - 0.001, Math.max(0, tt)));
  const write = (fn, history = false) => setClip(clip.id, (c) => fn(((c.keyframes ||= {})[prop] ||= [])), history ? undefined : { history: false });

  const dragPoint = (i) => (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    checkpoint();
    setUI({ kfProp: prop });
    seekTo(frames[i].t);
    const r = svg.current.getBoundingClientRect();
    const sx = e.clientX;
    const t0 = frames[i].t;
    const fps = getProject().fps || 30;
    const move = (ev) => {
      const arr = getProject().clips.find((c) => c.id === clip.id)?.keyframes?.[prop];
      if (!arr) return;
      const prev = arr[i - 1]?.t ?? -Infinity;
      const next = arr[i + 1]?.t ?? Infinity;
      let nt = t0 + (ev.clientX - sx) / zoom;
      nt = Math.round(nt * fps) / fps; // whole frames
      nt = Math.min(next - 1 / fps, Math.max(prev + 1 / fps, Math.max(0, Math.min(dur, nt))));
      const nv = vOf(Math.min(GRAPH_H, Math.max(0, ev.clientY - r.top)));
      write((a) => {
        a[i].t = +nt.toFixed(3);
        a[i].v = +nv.toFixed(4);
      });
      seekTo(nt);
    };
    const up = () => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
  };

  const addAt = (e) => {
    const r = svg.current.getBoundingClientRect();
    const tt = Math.max(0, Math.min(dur, ((e.clientX - r.left) / W) * dur));
    if (frames.some((f) => Math.abs(f.t - tt) < EPS)) return;
    const v = vOf(e.clientY - r.top);
    write((a) => {
      a.push({ t: +tt.toFixed(3), v: +v.toFixed(4) });
      a.sort((p, q) => p.t - q.t);
    }, true);
    seekTo(tt);
  };

  // curve presets act on the keyframe at the playhead (or the last one before it)
  const target = atHead >= 0 ? atHead : frames.reduce((k, f, i) => (f.t <= local ? i : k), 0);
  const curCurve = frames[target]?.ease || 'linear';
  const setCurve = (id) =>
    frames.length > 1 &&
    write((a) => {
      if (id === 'linear') delete a[target].ease;
      else a[target].ease = id;
    }, true);

  const times = frames.map((f) => f.t);
  const prevT = [...times].reverse().find((tt) => tt < local - EPS);
  const nextT = times.find((tt) => tt > local + EPS);
  const inClip = local >= 0 && local <= dur;

  let row = 0;
  return (
    <div className="kfp" style={{ left: clip.start * zoom, width: W }} onPointerDown={(e) => e.stopPropagation()}>
      {groups.map(([name, list]) => (
        <div key={name} className="kfp-group">
          <div className="kfp-group__bar" />
          {list.map((p) => {
            row++;
            return (
              <div key={p} className={`kfp-row ${p === prop ? 'is-on' : ''}`} onClick={() => setUI({ kfProp: p })}>
                <span className="kfp-row__line" />
                {(clip.keyframes?.[p] || []).map((f) => (
                  <button
                    key={f.t}
                    type="button"
                    className={`kfp-dia ${Math.abs(f.t - local) < EPS ? 'is-on' : ''}`}
                    style={{ left: x(f.t) }}
                    title={`${propLabel(p)} · ${f.t.toFixed(2)}s — click to jump here`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setUI({ kfProp: p });
                      seekTo(f.t);
                    }}
                  />
                ))}
              </div>
            );
          })}
        </div>
      ))}

      <div className="kfp-bar">
        <span className="kfp-bar__name">{propLabel(prop)}</span>
        <span className="kfp-bar__curves" role="radiogroup" aria-label="Keyframe curve">
          {CURVES.map(([id, label, icon]) => (
            <button key={id} type="button" role="radio" aria-checked={curCurve === id} className={curCurve === id && frames.length > 1 ? 'is-on' : ''} disabled={frames.length < 2} title={`${label} — from this keyframe to the next`} onClick={() => setCurve(id)}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {icon}
              </svg>
            </button>
          ))}
        </span>
        <span className="kfp-bar__nav">
          <button type="button" disabled={prevT == null} onClick={() => seekTo(prevT)} title="Previous keyframe" aria-label="Previous keyframe">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 4 5.5 8 10 12z" fill="currentColor" /></svg>
          </button>
          <button type="button" className={`kfp-bar__add ${atHead >= 0 ? 'is-on' : ''}`} disabled={!inClip} onClick={() => toggleKeyframe(clip.id, prop)} title={atHead >= 0 ? 'Remove the keyframe at the playhead' : 'Add a keyframe at the playhead'} aria-label="Add or remove keyframe">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5 13.5 8 8 13.5 2.5 8z" /></svg>
          </button>
          <button type="button" disabled={nextT == null} onClick={() => seekTo(nextT)} title="Next keyframe" aria-label="Next keyframe">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4.5 4L6 12z" fill="currentColor" /></svg>
          </button>
        </span>
        <button type="button" className="kfp-bar__x" onClick={() => setUI({ kfPanel: null })} title="Close the keyframe panel" aria-label="Close keyframe panel">
          ×
        </button>
      </div>

      <div className="kfp-graph" style={{ height: GRAPH_H }}>
        <span className="kfp-graph__hi">{fmt(hi - pad)}</span>
        <span className="kfp-graph__lo">{fmt(lo + pad)}</span>
        {!frames.length && <span className="kfp-graph__empty">No keyframes on {propLabel(prop)} yet — click ◆ above to add one at the playhead, or double-click here</span>}
        <svg ref={svg} width={W} height={GRAPH_H} onDoubleClick={addAt} aria-label={`${propLabel(prop)} curve — drag points, double-click to add a keyframe`}>
          {[0.25, 0.5, 0.75].map((k) => (
            <line key={k} className="kfp-graph__grid" x1="0" x2={W} y1={GRAPH_H * k} y2={GRAPH_H * k} />
          ))}
          <path className="kfp-graph__fill" d={`${path} L${W} ${GRAPH_H} L0 ${GRAPH_H}Z`} />
          <path className="kfp-graph__line" d={path} />
          {inClip && <line className="kfp-graph__ph" x1={x(local)} x2={x(local)} y1="0" y2={GRAPH_H} />}
          {frames.map((f, i) => (
            <g key={i} className={`kfp-pt ${i === target && atHead >= 0 ? 'is-on' : ''}`} transform={`translate(${x(f.t)} ${y(f.v)})`} onPointerDown={dragPoint(i)}>
              <rect x="-6" y="-6" width="12" height="12" rx="2" transform="rotate(45)" />
              <title>{`${propLabel(prop)} ${fmt(f.v)} at ${f.t.toFixed(2)}s — drag to change`}</title>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
