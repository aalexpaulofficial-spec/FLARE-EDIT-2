import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import AiToolOverlay from './AiToolOverlay.jsx';
import Icon from '../../components/Icon.jsx';
import { useProject, useUI, update, setUI, getProject, getUI, checkpoint, clipEnd, toast } from '../store.js';
import { useTime, usePlaying, formatTC } from '../timeStore.js';
import { PREVIEW_KEY, engine } from '../engine/engine.js';
import { addMedia, addTitle, addGenerated, requireFeature, select, setTransform, applyEffect, applyFilter, addEffectLayer, setMaskValue, applyTransition, addSplitClip, fillSlot, openTextEdit, addFilterLayer } from '../actions.js';
import { splitById, slotAt } from '../splits.js';
import { VISUAL_KINDS } from '../store.js';
import { BACKGROUNDS, STOCK_PHOTOS } from '../library.js';
import { importFiles, importStock } from '../engine/media.js';
import { snapshotFrame, snapshotSize } from '../engine/exporter.js';
import { ASPECTS } from '../store.js';
import { DRAG_TYPE } from './Panels.jsx';

/* ------------------------------------------------------------------ */
/* Fullscreen                                                          */
/* ------------------------------------------------------------------ */
let viewerEl = null;
let windowFs = false; // fallback "fill the window" mode when the Fullscreen API is blocked
const fsChanged = () => {
  window.dispatchEvent(new Event('flare-fullscreen'));
  engine.requestDraw();
};
export const isFullscreen = () => !!document.fullscreenElement || windowFs;

export function toggleFullscreen() {
  if (document.fullscreenElement) {
    document.exitFullscreen?.();
    return;
  }
  if (windowFs) {
    windowFs = false;
    fsChanged();
    return;
  }
  const fallback = () => {
    if (!document.fullscreenElement) {
      windowFs = true;
      fsChanged();
    }
  };
  try {
    const p = viewerEl?.requestFullscreen?.({ navigationUI: 'hide' });
    if (!p) return fallback();
    p.catch(fallback);
    // Some embedded browsers neither enter full screen nor reject — fall back after a moment.
    setTimeout(fallback, 400);
  } catch {
    fallback();
  }
}

/**
 * Full screen player bar (Filmora-style): the seek bar + controls float over the picture,
 * fade out after a short idle, and come back when the mouse moves to the bottom of the screen
 * (they stay while the pointer is on them).
 */
function useFsBar(fs, section) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (!fs) {
      setOn(true);
      return undefined;
    }
    let timer = 0;
    const el = section.current;
    const hideSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setOn(false), 2200);
    };
    const onMove = (e) => {
      const r = el?.getBoundingClientRect();
      const nearBottom = r ? e.clientY > r.bottom - Math.max(120, r.height * 0.16) : false;
      const overBar = e.target?.closest?.('.transport, .vr-scrub');
      if (nearBottom || overBar) {
        setOn(true);
        if (overBar) clearTimeout(timer);
        else hideSoon();
      } else hideSoon();
    };
    const onLeave = () => hideSoon();
    setOn(true);
    hideSoon();
    el?.addEventListener('pointermove', onMove);
    el?.addEventListener('pointerleave', onLeave);
    return () => {
      clearTimeout(timer);
      el?.removeEventListener('pointermove', onMove);
      el?.removeEventListener('pointerleave', onLeave);
    };
  }, [fs, section]);
  return on;
}

function useFullscreen() {
  const [fs, setFs] = useState(false);
  useEffect(() => {
    const on = () => {
      setFs(isFullscreen());
      engine.requestDraw();
    };
    document.addEventListener('fullscreenchange', on);
    window.addEventListener('flare-fullscreen', on);
    return () => {
      document.removeEventListener('fullscreenchange', on);
      window.removeEventListener('flare-fullscreen', on);
    };
  }, []);
  return fs;
}

/** Where the canvas image is drawn on screen (handles object-fit: contain). */
function displayRect(canvas, stage) {
  const cr = canvas.getBoundingClientRect();
  const sr = stage.getBoundingClientRect();
  const ratio = engine.W / engine.H;
  let w = cr.width;
  let h = cr.height;
  if (w / h > ratio) w = h * ratio;
  else h = w / ratio;
  return { left: cr.left - sr.left + (cr.width - w) / 2, top: cr.top - sr.top + (cr.height - h) / 2, scale: w / engine.W, sr, cr };
}

function Timecode() {
  const t = useTime();
  const dur = useProject((p) => p.clips.reduce((m, c) => Math.max(m, c.start + (c.out - c.in) / (c.speed || 1)), 0));
  return (
    <span className="tc">
      {formatTC(t)} <em>/ {formatTC(dur)}</em>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Free-transform box                                                  */
/* ------------------------------------------------------------------ */
/** Start dragging the selected clip on the canvas (move / scale / rotate). */
function beginTransform(e, clip, mode, stage, canvas) {
  e.preventDefault();
  e.stopPropagation();
  const track = getProject().tracks.find((t) => t.id === clip.trackId);
  if (track?.locked) return toast('Track is locked', 'Unlock the track to transform this clip.');
  engine.pause();
  const d = displayRect(canvas, stage);
  const box = engine.clipBox(clip);
  const cx = d.sr.left + d.left + box.x * d.scale;
  const cy = d.sr.top + d.top + box.y * d.scale;
  const tr0 = { ...clip.transform };
  const kf = clip.keyframes || {};
  const local = engine.t - clip.start;
  const val = (p) => {
    const f = kf[p];
    if (!f?.length) return tr0[p];
    // current keyframed value
    if (local <= f[0].t) return f[0].v;
    for (let i = 1; i < f.length; i++) if (local <= f[i].t) return f[i - 1].v + ((f[i].v - f[i - 1].v) * (local - f[i - 1].t)) / (f[i].t - f[i - 1].t || 1);
    return f[f.length - 1].v;
  };
  const x0 = val('x');
  const y0 = val('y');
  const s0 = val('scale');
  const r0 = val('rotation');
  const d0 = Math.hypot(e.clientX - cx, e.clientY - cy) || 1;
  const a0 = Math.atan2(e.clientY - cy, e.clientX - cx);
  const sx = e.clientX;
  const sy = e.clientY;
  let started = false;
  const live = { history: false };
  const move = (ev) => {
    if (!started) {
      if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 2) return;
      started = true;
      checkpoint();
      document.body.classList.add('is-transforming');
    }
    if (mode === 'move') {
      let nx = x0 + (ev.clientX - sx) / d.scale / engine.W;
      let ny = y0 + (ev.clientY - sy) / d.scale / engine.H;
      if (!ev.altKey) {
        if (Math.abs(nx) < 0.012) nx = 0; // snap to centre
        if (Math.abs(ny) < 0.012) ny = 0;
      }
      setTransform(clip.id, 'x', +nx.toFixed(4), live);
      setTransform(clip.id, 'y', +ny.toFixed(4), live);
    } else if (mode === 'scale') {
      let s = s0 * (Math.hypot(ev.clientX - cx, ev.clientY - cy) / d0);
      if (!ev.altKey && Math.abs(s - 1) < 0.03) s = 1;
      setTransform(clip.id, 'scale', +Math.min(6, Math.max(0.05, s)).toFixed(3), live);
    } else if (mode === 'rotate') {
      let r = r0 + ((Math.atan2(ev.clientY - cy, ev.clientX - cx) - a0) * 180) / Math.PI;
      r = ((r + 540) % 360) - 180;
      if (ev.shiftKey) r = Math.round(r / 15) * 15;
      else if (Math.abs(r) < 2) r = 0;
      setTransform(clip.id, 'rotation', +r.toFixed(1), live);
    }
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    document.body.classList.remove('is-transforming');
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

/**
 * Inline title editing: double-click a title on the canvas (or on the timeline) to type straight into it.
 * Enter = done · Shift+Enter = new line · Esc = cancel. The whole edit is one undo step.
 */
function TextEditor({ stage, canvas }) {
  const id = useUI((u) => u.textEdit);
  const clip = useProject((p) => (id ? p.clips.find((c) => c.id === id) : null));
  const ref = useRef(null);
  const orig = useRef(null);
  useTime();
  useEffect(() => {
    if (!clip) return;
    orig.current = clip.text.content;
    checkpoint();
    const el = ref.current;
    if (el) {
      el.focus();
      el.select();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => {
    if (id && !clip) setUI({ textEdit: null });
  }, [id, clip]);
  if (!clip || !canvas.current || !stage.current) return null;
  const d = displayRect(canvas.current, stage.current);
  const b = engine.clipBox(clip);
  const scale = clip.transform?.scale ?? 1;
  const fs = Math.max(13, Math.min(120, (clip.text.size || 96) * (engine.H / 1080) * scale * d.scale));
  const lines = Math.max(1, String(clip.text.content).split('\n').length);
  const w = Math.max(180, b.w * d.scale + 24);
  const h = Math.max(fs * 1.3 * lines + 16, b.h * d.scale + 12);
  const write = (v) => update((p) => {
    const c = p.clips.find((x) => x.id === clip.id);
    if (c?.text) c.text.content = v;
  }, { history: false });
  const close = () => {
    // an empty title would be invisible — keep the previous text instead
    if (!String(getProject().clips.find((x) => x.id === clip.id)?.text?.content ?? '').trim() && orig.current) write(orig.current);
    setUI({ textEdit: null });
  };
  return (
    <div className="txt-edit" style={{ left: d.left + b.x * d.scale - w / 2, top: d.top + b.y * d.scale - h / 2, width: w, height: h, transform: `rotate(${b.rot}deg)` }} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
      <textarea
        ref={ref}
        value={clip.text.content}
        spellCheck={false}
        aria-label="Title text"
        style={{ fontFamily: `'${clip.text.font || 'Inter'}', Inter, sans-serif`, fontWeight: clip.text.weight || 700, fontSize: fs, textAlign: clip.text.align || 'center' }}
        onChange={(e) => write(e.target.value)}
        onBlur={close}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') {
            e.preventDefault();
            write(orig.current ?? clip.text.content);
            close();
          } else if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            close();
          }
        }}
      />
      <span className="txt-edit__hint">Enter = done · Shift+Enter = new line · Esc = cancel</span>
    </div>
  );
}

function SelectionBox({ stage, canvas }) {
  const selectedId = useUI((u) => u.selectedId);
  const clip = useProject((p) => p.clips.find((c) => c.id === selectedId));
  const t = useTime();
  const [, force] = useState(0);
  useEffect(() => {
    const ro = new ResizeObserver(() => force((x) => x + 1));
    ro.observe(stage.current);
    const on = () => setTimeout(() => force((x) => x + 1), 60);
    document.addEventListener('fullscreenchange', on);
    return () => {
      ro.disconnect();
      document.removeEventListener('fullscreenchange', on);
    };
  }, [stage]);
  const editing = useUI((u) => u.textEdit);
  if (!clip || editing === clip.id || clip.kind === 'audio' || clip.kind === 'effect' || clip.kind === 'mograph' || clip.kind === 'split' || !canvas.current || !stage.current) return null;
  if (t < clip.start || t >= clipEnd(clip)) return null;
  const track = getProject().tracks.find((tr) => tr.id === clip.trackId);
  if (track?.hidden) return null;
  const d = displayRect(canvas.current, stage.current);
  const b = engine.clipBox(clip);
  const w = b.w * d.scale;
  const h = b.h * d.scale;
  // Small boxes (a short title, a shrunk picture): the handles move outside the box so the
  // whole box stays free to grab and drag; tiny boxes keep just the corner handles.
  const size = w < 40 || h < 26 ? 'is-tiny' : w < 90 || h < 48 ? 'is-small' : '';
  const handles = size ? ['nw', 'ne', 'se', 'sw'] : ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const start = (mode) => (e) => e.button === 0 && beginTransform(e, clip, mode, stage.current, canvas.current);
  // A title (or picture) above the selected clip wins the click: select / drag / edit that one instead.
  const topAt = (e) => {
    const x = (e.clientX - d.sr.left - d.left) / d.scale;
    const y = (e.clientY - d.sr.top - d.top) / d.scale;
    const hit = engine.hitTest(x, y);
    return hit && hit.id !== clip.id ? hit : null;
  };
  const onMove = (e) => {
    if (e.button !== 0) return;
    const other = topAt(e);
    if (other && other.kind === 'text') {
      select(other.id);
      return beginTransform(e, other, 'move', stage.current, canvas.current);
    }
    start('move')(e);
  };
  return (
    <div
      className={`xform ${size} ${track?.locked ? 'is-locked' : ''}`}
      style={{ left: d.left + b.x * d.scale - w / 2, top: d.top + b.y * d.scale - h / 2, width: w, height: h, transform: `rotate(${b.rot}deg)` }}
      onPointerDown={onMove}
      onDoubleClick={(e) => {
        e.stopPropagation();
        const other = topAt(e);
        openTextEdit(other?.kind === 'text' ? other : clip);
      }}
      title={clip.kind === 'text' ? 'Double-click to edit the text' : undefined}
    >
      <span className="xform__label">{clip.kind === 'text' ? 'Title' : clip.name || 'Clip'} · {Math.round(clip.transform.scale * 100)}%</span>
      {handles.map((p) => (
        <i key={p} className={`xform__h xform__h--${p}`} onPointerDown={start('scale')} />
      ))}
      <span className="xform__rot-line" />
      <i className="xform__rot" onPointerDown={start('rotate')} title="Drag to rotate (Shift = 15° steps)" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Mask layer outline + direct-manipulation handles on the preview      */
/* ------------------------------------------------------------------ */
function MaskOverlay({ stage, canvas }) {
  const selectedId = useUI((u) => u.selectedId);
  const maskId = useUI((u) => u.maskId);
  const editing = useUI((u) => u.maskEdit);
  const clip = useProject((p) => p.clips.find((c) => c.id === selectedId));
  const t = useTime();
  if (!clip || !canvas.current || !stage.current || !VISUAL_KINDS.has(clip.kind)) return null;
  if (t < clip.start || t >= clipEnd(clip)) return null;
  const mb = engine.maskBox(clip, maskId);
  if (!mb) return null;
  const d = displayRect(canvas.current, stage.current);
  const w = Math.max(4, mb.w * d.scale);
  const h = Math.max(4, mb.h * d.scale);
  const left = d.left + mb.cx * d.scale;
  const top = d.top + mb.cy * d.scale;
  const rad = (mb.angle * Math.PI) / 180;

  // Pointer → mask-local canvas coordinates (origin at the mask centre, axes along the mask).
  const toLocal = (ev) => {
    const px = (ev.clientX - d.sr.left - d.left) / d.scale - mb.cx;
    const py = (ev.clientY - d.sr.top - d.top) / d.scale - mb.cy;
    return { x: px * Math.cos(-rad) - py * Math.sin(-rad), y: px * Math.sin(-rad) + py * Math.cos(-rad), ax: px, ay: py };
  };

  const startDrag = (e, mode) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    engine.pause();
    checkpoint();
    const start = toLocal(e);
    const s0 = mb.scale;
    const r0 = mb.rotation;
    const d0 = Math.hypot(start.x, start.y) || 1;
    const a0 = Math.atan2(start.ay, start.ax);
    const sx = e.clientX;
    const sy = e.clientY;
    const ca = (-mb.clipRot * Math.PI) / 180;
    const live = { history: false };
    const set = (prop, v) => setMaskValue(clip.id, mb.id, prop, +v.toFixed(4), live);
    const unit = mb.scale * mb.clipScale; // canvas px per (mask width × frame width)
    const move = (ev) => {
      const p = toLocal(ev);
      if (mode === 'move') {
        // screen delta → canvas → undo the clip's rotation & scale → normalised position
        const dx = (ev.clientX - sx) / d.scale;
        const dy = (ev.clientY - sy) / d.scale;
        const lx = (dx * Math.cos(ca) - dy * Math.sin(ca)) / mb.clipScale;
        const ly = (dx * Math.sin(ca) + dy * Math.cos(ca)) / mb.clipScale;
        set('x', Math.min(1.5, Math.max(-1.5, mb.x + lx / (mb.R.w / 2))));
        set('y', Math.min(1.5, Math.max(-1.5, mb.y + ly / (mb.R.h / 2))));
      } else if (mode === 'scale') {
        set('scale', Math.min(3, Math.max(0.05, (s0 * Math.hypot(p.x, p.y)) / d0)));
      } else if (mode === 'width') {
        set('width', Math.min(2, Math.max(0.01, (2 * Math.abs(p.x)) / (mb.R.w * unit))));
      } else if (mode === 'height') {
        set('height', Math.min(2, Math.max(0.01, (2 * Math.abs(p.y)) / (mb.R.h * unit))));
      } else if (mode === 'rotate') {
        let r = r0 + ((Math.atan2(p.ay, p.ax) - a0) * 180) / Math.PI;
        r = ((r + 540) % 360) - 180;
        if (ev.shiftKey) r = Math.round(r / 15) * 15;
        set('rotation', r);
      } else if (mode === 'radius') {
        const inset = Math.min(p.x + mb.w / 2, p.y + mb.h / 2);
        set('radius', Math.min(1, Math.max(0, inset / (Math.min(mb.w, mb.h) / 2))));
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('is-transforming');
    };
    document.body.classList.add('is-transforming');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const rr = mb.shape === 'rect' ? (Math.min(w, h) / 2) * Math.min(1, Math.max(0, mb.radius)) : 0;
  const rDot = Math.max(10, rr * 0.71 + 6);
  const H = (cls, mode, style, title) => <i className={`mask-h mask-h--${cls}`} style={style} onPointerDown={(e) => startDrag(e, mode)} title={title} />;
  return (
    <div
      className={`mask-ov ${editing ? 'is-editing' : ''}`}
      style={{ left: left - w / 2, top: top - h / 2, width: w, height: h, transform: `rotate(${mb.angle}deg)` }}
      onPointerDown={editing ? (e) => startDrag(e, 'move') : undefined}
      title={editing ? 'Drag to move the mask' : undefined}
    >
      <svg className="mask-ov__shape" width={w} height={h} fill="none" stroke="#ffd36b" strokeWidth="1.5" strokeDasharray={editing ? '0' : '6 4'} aria-hidden="true">
        {mb.shape === 'ellipse' ? <ellipse cx={w / 2} cy={h / 2} rx={w / 2 - 0.75} ry={h / 2 - 0.75} /> : <rect x="0.75" y="0.75" width={w - 1.5} height={h - 1.5} rx={rr} />}
      </svg>
      <span className="mask-ov__label">
        {mb.name}
        {mb.invert ? ' · INV' : ''}
      </span>
      {editing && (
        <>
          {H('nw', 'scale', { left: 0, top: 0 }, 'Scale')}
          {H('ne', 'scale', { left: w, top: 0 }, 'Scale')}
          {H('se', 'scale', { left: w, top: h }, 'Scale')}
          {H('sw', 'scale', { left: 0, top: h }, 'Scale')}
          {H('e', 'width', { left: w, top: h / 2 }, 'Width')}
          {H('w', 'width', { left: 0, top: h / 2 }, 'Width')}
          {H('n', 'height', { left: w / 2, top: 0 }, 'Height')}
          {H('s', 'height', { left: w / 2, top: h }, 'Height')}
          <span className="mask-ov__rot-line" />
          {H('rot', 'rotate', { left: w / 2, top: -28 }, 'Rotate (Shift = 15° steps)')}
          {mb.shape === 'rect' && H('radius', 'radius', { left: rDot, top: rDot }, 'Corner radius')}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/** Save the frame under the playhead as a lossless PNG at the native resolution of what is on screen (project aspect). */
let snapping = false;
export async function takeSnapshot() {
  const p = getProject();
  if (snapping) return;
  if (!p.clips.length) {
    toast('Nothing to capture', 'Add a clip to the timeline first.');
    return;
  }
  snapping = true;
  engine.pause();
  const tc = formatTC(engine.t).replace(/[:;.]/g, '-');
  const name = `${(p.name || 'FLARE EDIT').replace(/[^\w\- ]+/g, '').trim() || 'FLARE EDIT'}_snapshot_${tc}.png`;
  try {
    // Ask where to save first (needs the click's user gesture), then render the frame.
    let handle = null;
    if (typeof window.showSaveFilePicker === 'function') {
      try {
        handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'PNG image', accept: { 'image/png': ['.png'] } }] });
      } catch (e) {
        if (e?.name === 'AbortError') return; // cancelled — nothing saved
        handle = null; // picker unavailable here → normal download below
      }
    }
    // Native resolution of the sharpest visible source (1080p floor, 10K cap), rendered at full size — lossless PNG.
    const [W, H] = snapshotSize(p.aspect, engine.t, ASPECTS);
    const blob = await snapshotFrame(W, H);
    if (handle) {
      const w = await handle.createWritable();
      await w.write(blob);
      await w.close();
      toast('Snapshot saved', `${handle.name} · ${W}×${H}`);
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('Snapshot saved', `${name} · ${W}×${H}`);
  } catch (e) {
    toast('Snapshot failed', e.message);
  } finally {
    snapping = false;
  }
}

/** Preview quality (affects only the editor preview — never the export). 1080p is the default. */
const QUALITY = [
  { long: 1280, label: '720p', desc: 'HD · lighter' },
  { long: 1920, label: '1080p', desc: 'Full HD · default' },
  { long: 2560, label: '2K', desc: 'QHD · sharper' },
  { long: 3840, label: '4K', desc: 'UHD · needs a fast GPU' },
];
const ASPECT_MENU = [
  ['16:9', 'Landscape', 16, 9],
  ['9:16', 'Vertical', 9, 16],
  ['1:1', 'Square', 1, 1],
  ['4:5', 'Portrait', 4, 5],
  ['21:9', 'Cinema', 21, 9],
];
const Tick = () => (
  <svg className="vr-opt__tick" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.8 8.4 6.6 11.2 12.2 5.2" />
  </svg>
);
/** Preview frame rate while playing. 30 fps is the default; more rates can be added here. */
const PREVIEW_FPS = [
  { fps: 24, desc: 'Cinematic' },
  { fps: 30, desc: 'Standard · default' },
  { fps: 60, desc: 'Smooth · heavier' },
];

/** Reference scrubber: purple progress bar + current / total time box. */
function Scrubber() {
  const t = useTime();
  const dur = useProject((p) => p.clips.reduce((m, c) => Math.max(m, c.start + (c.out - c.in) / (c.speed || 1)), 0));
  const pct = dur ? Math.min(100, (t / dur) * 100) : 0;
  const markers = useProject((p) => p.markers);
  return (
    <div className="vr-scrub">
      <span className="vr-scrub__track">
      {dur > 0 && markers.length > 0 && (
        <div className="vr-scrub__marks">
          {markers
            .filter((m) => m.t <= dur)
            .map((m) => (
              <button
                key={m.id}
                type="button"
                className="vr-scrub__mark"
                style={{ left: `${(m.t / dur) * 100}%`, '--mk': m.color || '#dbff02' }}
                onClick={() => (engine.pause(), engine.seek(m.t))}
                title={`${m.name || 'Marker'} · ${formatTC(m.t).slice(3)}`}
                aria-label={`Go to ${m.name || 'marker'}`}
              />
            ))}
        </div>
      )}
      <input
        type="range"
        min="0"
        max={dur || 1}
        step="0.001"
        value={Math.min(t, dur || 1)}
        style={{ '--pct': `${pct}%` }}
        onPointerDown={() => engine.pause()}
        onChange={(e) => engine.seek(parseFloat(e.target.value))}
        aria-label="Playhead position"
      />
      </span>
      <span className="vr-scrub__now">{formatTC(t).slice(3)}</span>
      <span className="vr-scrub__sep">/</span>
      <span className="vr-scrub__total">{formatTC(dur).slice(3)}</span>
    </div>
  );
}

/** Title-safe (80%) and action-safe (90%) guides over the picture. */
function SafeGuides({ canvas, stage, safe, grid }) {
  const [r, setR] = useState(null);
  useEffect(() => {
    const fit = () => {
      const c = canvas.current;
      const s = stage.current;
      if (!c || !s) return;
      const cr = c.getBoundingClientRect();
      const sr = s.getBoundingClientRect();
      // The canvas is object-fit: contain — measure the picture itself, not the letterboxed box.
      const k = Math.min(cr.width / (c.width || 1), cr.height / (c.height || 1));
      const w = c.width * k;
      const h = c.height * k;
      const r = { left: cr.left - sr.left + (cr.width - w) / 2, top: cr.top - sr.top + (cr.height - h) / 2, width: w, height: h };
      setR((o) => (o && Math.abs(o.left - r.left) < 0.5 && Math.abs(o.top - r.top) < 0.5 && Math.abs(o.width - r.width) < 0.5 && Math.abs(o.height - r.height) < 0.5 ? o : r));
    };
    fit();
    window.addEventListener('resize', fit);
    const iv = setInterval(fit, 500);
    return () => {
      window.removeEventListener('resize', fit);
      clearInterval(iv);
    };
  }, [canvas, stage]);
  if (!r) return null;
  return (
    <div className="vr-guides" style={r} aria-hidden="true">
      {safe && (
        <>
          <i className="vr-guides__action" />
          <i className="vr-guides__title" />
          <i className="vr-guides__h" />
          <i className="vr-guides__v" />
        </>
      )}
      {grid && (
        <>
          <i className="vr-guides__g vr-guides__g--v1" />
          <i className="vr-guides__g vr-guides__g--v2" />
          <i className="vr-guides__g vr-guides__g--h1" />
          <i className="vr-guides__g vr-guides__g--h2" />
        </>
      )}
    </div>
  );
}

export default function Viewer() {
  const canvas = useRef(null);
  const stage = useRef(null);
  const section = useRef(null);
  const playing = usePlaying();
  const fs = useFullscreen();
  const barOn = useFsBar(fs, section);
  const aspect = useProject((p) => p.aspect);
  const empty = useProject((p) => p.clips.length === 0);
  const [vol, setVol] = useState(1);
  const [dropFx, setDropFx] = useState(false);
  const [menu, setMenu] = useState(null);
  // Keep an open transport menu inside the screen (phones: the HD menu is wider than the space left of its button).
  useLayoutEffect(() => {
    if (!menu) return;
    const m = document.querySelector('.vr-transport .vr-menu');
    if (!m) return;
    m.style.transform = '';
    const r = m.getBoundingClientRect();
    const pad = 8;
    const dx = r.left < pad ? pad - r.left : r.right > innerWidth - pad ? innerWidth - pad - r.right : 0;
    if (dx) m.style.transform = `translateX(${Math.round(dx)}px)`;
  }, [menu]);
  const guides = useUI((u) => !!u.safeArea);
  const grid = useUI((u) => !!u.gridGuides);
  const setGuides = (v) => setUI({ safeArea: v });
  const setGrid = (v) => setUI({ gridGuides: v });
  const [quality, setQualityState] = useState(engine.previewLong);
  const [pfps, setPfpsState] = useState(engine.previewFps);
  const setPreviewFps = (fps) => {
    engine.previewFps = fps;
    engine.dropRendered(); // a rendered preview is tied to its frame rate
    setPfpsState(fps);
    setMenu(null);
  };
  const bg = useProject((p) => p.background || '#000000');
  const setQuality = (long) => {
    engine.previewLong = long;
    try {
      localStorage.setItem(PREVIEW_KEY, String(long));
    } catch {
      /* storage unavailable */
    }
    engine.syncSize(true);
    engine.requestDraw();
    setQualityState(long);
    setMenu(null);
  };
  useEffect(() => {
    if (!menu) return undefined;
    const out = (e) => !e.target.closest('.vr-menuwrap') && setMenu(null);
    window.addEventListener('pointerdown', out);
    return () => window.removeEventListener('pointerdown', out);
  }, [menu]);

  useEffect(() => {
    engine.attach(canvas.current);
    viewerEl = section.current;
  }, []);

  const toCanvas = (e) => {
    const d = displayRect(canvas.current, stage.current);
    return { x: (e.clientX - d.sr.left - d.left) / d.scale, y: (e.clientY - d.sr.top - d.top) / d.scale };
  };

  // Click the preview to select (and immediately drag) the clip under the cursor
  const onStagePointerDown = (e) => {
    if (e.button !== 0 || e.target.closest(".xform, .viewer__empty-actions, .vw-empty")) return;
    const { x, y } = toCanvas(e);
    const hit = engine.hitTest(x, y);
    select(hit ? hit.id : null);
    if (hit?.kind === 'split') {
      // Clicking a split-screen frame selects that frame in the Inspector.
      const i = slotAt(splitById(hit.split?.tpl) || { slots: [] }, x / engine.W, y / engine.H);
      if (i >= 0) setUI({ splitSlot: i, inspTab: 'video' });
      return;
    }
    if (hit) beginTransform(e, hit, 'move', stage.current, canvas.current);
  };

  /** The Split Screen frame under a canvas point (top-most split clip at the playhead), if any. */
  const splitSlotAt = (x, y) => {
    const hits = engine.activeAt(engine.t).filter((a) => a.clip.kind === 'split').reverse();
    for (const { clip } of hits) {
      const tpl = splitById(clip.split?.tpl);
      const i = tpl ? slotAt(tpl, x / engine.W, y / engine.H) : -1;
      if (i >= 0) return { clip, i };
    }
    return null;
  };

  const onDrop = async (e) => {
    e.preventDefault();
    setDropFx(false);
    const pt = toCanvas(e);
    const slotHit = splitSlotAt(pt.x, pt.y);
    if (e.dataTransfer.files.length) {
      const made = await importFiles(e.dataTransfer.files);
      // Dropped onto a split-screen frame → fills that frame.
      const vis = made.find((m) => m.type === 'video' || m.type === 'image');
      if (slotHit && vis) {
        fillSlot(slotHit.clip.id, slotHit.i, vis.id);
        select(slotHit.clip.id);
        return;
      }
      made.forEach((m) => addMedia(m.id));
      return;
    }
    const raw = e.dataTransfer.getData(DRAG_TYPE);
    if (!raw) return;
    const d = JSON.parse(raw);
    const dm = d.type === 'media' && getProject().media.find((x) => x.id === d.id);
    if (dm && slotHit && (dm.type === 'video' || dm.type === 'image')) {
      fillSlot(slotHit.clip.id, slotHit.i, dm.id);
      select(slotHit.clip.id);
    } else if (d.type === 'media') addMedia(d.id);
    else if (d.type === 'title') {
      // Attach to the clip under the cursor in the preview (or the one at the playhead).
      const { x, y } = toCanvas(e);
      const hit = engine.hitTest(x, y);
      const host = hit?.parentId ? getProject().clips.find((c) => c.id === hit.parentId) : hit;
      addTitle(d.id, { clipId: host && host.kind !== 'text' ? host.id : undefined });
    } else if (d.type === 'background') {
      const b = BACKGROUNDS.find((x) => x.id === d.id);
      addGenerated({ ...b.gen }, { name: b.name });
    } else if (d.type === 'filter') {
      const { x, y } = toCanvas(e);
      const hit = engine.hitTest(x, y);
      const target = hit?.parentId ? getProject().clips.find((c) => c.id === hit.parentId) : hit;
      if (target && VISUAL_KINDS.has(target.kind) && target.kind !== 'text') {
        if (applyFilter(target.id, d.id)) select(target.id);
      } else addFilterLayer(d.id); // no footage under the cursor → filter clip at the playhead
    } else if (d.type === 'effect') {
      const { x, y } = toCanvas(e);
      const target = engine.hitTest(x, y);
      if (target && VISUAL_KINDS.has(target.kind)) {
        applyEffect(target.id, d.id);
        select(target.id);
      } else addEffectLayer(d.id); // no footage under the cursor → effect layer at the playhead

    } else if (d.type === 'transition') {
      const { x, y } = toCanvas(e);
      const target = engine.hitTest(x, y);
      if (target && VISUAL_KINDS.has(target.kind)) {
        applyTransition(target.id, d.id, 'in', d.duration || 0.8);
        select(target.id);
      } else toast('Drop the transition onto a clip', 'Or onto the cut between two clips on the timeline.');
    } else if (d.type === 'split') {
      addSplitClip(d.id);
    }
  };

  return (
    <section className={`viewer ${fs ? 'is-fullscreen' : ''} ${fs && !barOn ? 'is-bar-hidden' : ''}`} ref={section}>
      <div
        className={`viewer__stage ${dropFx ? 'is-drop' : ''}`}
        ref={stage}
        onPointerDown={onStagePointerDown}
        onDragOver={(e) => {
          e.preventDefault();
          if (!dropFx) setDropFx(true);
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setDropFx(false)}
        onDrop={onDrop}
        onDoubleClick={(e) => {
          if (e.target.closest('.xform, .txt-edit')) return;
          const { x, y } = toCanvas(e);
          const hit = engine.hitTest(x, y);
          if (hit?.kind === 'text' && openTextEdit(hit)) return;
          engine.toggle();
        }}
      >
        <canvas ref={canvas} className={`viewer__canvas ${empty ? 'is-empty' : ''}`} />
        {empty && (
          <div className="vw-empty" role="status">
            <span className="vw-empty__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5" width="18" height="14" rx="2.5" />
                <path d="m10 9.5 4.5 2.5-4.5 2.5z" />
              </svg>
            </span>
            <strong>Your preview will <em>appear here</em></strong>
            <span>Import a video or image, then drag it onto the timeline.</span>
            <div className="vw-empty__actions">
              <button type="button" className="vw-empty__btn" onClick={() => {
                  setUI({ side: 'media' });
                  // The Media panel may need a frame to mount before its file picker exists.
                  setTimeout(() => document.querySelector('.lib input[type=file][accept*="video"]')?.click(), 50);
                }}>
                Import media
              </button>
              <button type="button" className="vw-empty__btn vw-empty__btn--ghost" onClick={() => setUI({ panel: 'templates' })}>
                Browse templates
              </button>
            </div>
          </div>
        )}
        {(guides || grid) && <SafeGuides canvas={canvas} stage={stage} safe={guides} grid={grid} />}
        {!playing && <SelectionBox stage={stage} canvas={canvas} />}
        {!playing && <TextEditor stage={stage} canvas={canvas} />}
        {!playing && <MaskOverlay stage={stage} canvas={canvas} />}
        {!playing && <AiToolOverlay getRect={() => (canvas.current && stage.current ? displayRect(canvas.current, stage.current) : null)} />}
      </div>

      <Scrubber />
      {/* Player controls (reference): canvas options · transport (centred) · view options */}
      <div className="transport vr-transport">
        <div className="vr-ctrl vr-ctrl--left">
          <label className="vr-render vr-pill" title="Background colour — fills empty areas of the frame">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22a10 10 0 1 1 10-10c0 2.2-1.8 3.5-3.6 3.5H16a2 2 0 0 0-1.5 3.3A2 2 0 0 1 12 22z" />
              <circle cx="7.5" cy="11" r="1" />
              <circle cx="10.5" cy="7" r="1" />
              <circle cx="15" cy="7.5" r="1" />
            </svg>
            <span className="vr-pill__txt">Background</span>
            <i className="vr-pill__swatch" style={{ background: bg }} />
            <input type="color" value={bg} onPointerDown={checkpoint} onChange={(e) => update((p) => void (p.background = e.target.value), { history: false })} aria-label="Canvas background colour" />
          </label>
          <div className="vr-menuwrap">
            <button className={`vr-render vr-pill ${menu === 'aspect' ? 'is-open' : ''}`} onClick={() => setMenu(menu === 'aspect' ? null : 'aspect')} title={`Aspect ratio · ${aspect}`} aria-label="Aspect ratio">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2.5" y="5" width="19" height="14" rx="2" />
                <path d="M6 12V9h3M18 12v3h-3" />
              </svg>
              {aspect}
              <svg className="vr-pill__chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4.5 6.5 8 10l3.5-3.5" />
              </svg>
            </button>
            {menu === 'aspect' && (
              <div className="vr-menu vr-menu--opts vr-menu--aspect" role="menu">
                <span className="vr-menu__lab">Aspect ratio</span>
                {ASPECT_MENU.map(([v, l, aw, ah]) => {
                  const k = 18 / Math.max(aw, ah);
                  return (
                    <button key={v} role="menuitemradio" aria-checked={aspect === v} className={`vr-opt ${aspect === v ? 'is-on' : ''}`} onClick={() => (update((p) => void (p.aspect = v)), setMenu(null))}>
                      <span className="vr-opt__icon" aria-hidden="true">
                        <i style={{ width: Math.max(6, Math.round(aw * k)), height: Math.max(6, Math.round(ah * k)) }} />
                      </span>
                      <span className="vr-opt__text">
                        <b>{l}</b>
                        <small>{v}</small>
                      </span>
                      {aspect === v && <Tick />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="vr-transport__left">
          <button onClick={() => engine.seek(Math.max(0, engine.t - 5))} className="vr-opt-skip" title="Back 5 seconds" aria-label="Back 5 seconds">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3.6 8a4.6 4.6 0 1 0 1.4-3.3" />
              <path d="M3.2 2.6v2.6h2.6" />
            </svg>
          </button>
          <button onClick={() => engine.seek(0)} title="Go to start (Home)" aria-label="Go to start">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round">
              <path d="M4 3.5v9" />
              <path d="M12 3.6v8.8L6 8z" />
            </svg>
          </button>
          <button onClick={() => engine.toggle()} title="Play / Pause (Space)" aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? (
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
                <rect x="4" y="3.5" width="2.6" height="9" rx="0.6" />
                <rect x="9.4" y="3.5" width="2.6" height="9" rx="0.6" />
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
                <path d="M5 3.4v9.2L12.4 8z" />
              </svg>
            )}
          </button>
          <button
            onClick={() => {
              engine.pause();
              engine.seek(0);
            }}
            title="Stop"
            aria-label="Stop"
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
              <rect x="3.8" y="3.8" width="8.4" height="8.4" rx="1.4" />
            </svg>
          </button>
          <button onClick={() => engine.seek(engine.duration())} title="Go to end (End)" aria-label="Go to end">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round">
              <path d="M4 3.6v8.8L10 8z" />
              <path d="M12 3.5v9" />
            </svg>
          </button>
          <button onClick={() => engine.seek(Math.min(engine.duration(), engine.t + 5))} className="vr-opt-skip" title="Forward 5 seconds" aria-label="Forward 5 seconds">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12.4 8a4.6 4.6 0 1 1-1.4-3.3" />
              <path d="M12.8 2.6v2.6h-2.6" />
            </svg>
          </button>
        </div>
        <div className="vr-transport__right">
          <div className="vr-menuwrap">
            <button className={`vr-quality ${menu === 'q' ? 'is-on' : ''}`} onClick={() => setMenu(menu === 'q' ? null : 'q')} title="Preview quality" aria-label="Preview quality">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2.5" y="4.5" width="19" height="15" rx="2" />
                <path d="M7 15V9M7 12h3M10 9v6M13.5 9h1.8a3 3 0 0 1 0 6h-1.8z" />
              </svg>
              {QUALITY.find((q) => q.long === quality)?.label || '1080p'} · {pfps} FPS
              <svg className="vr-chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4.5 6.5 8 10l3.5-3.5" />
              </svg>
            </button>
            {menu === 'q' && (
              <div className="vr-menu vr-menu--right vr-menu--opts vr-menu--q" role="menu">
                <div className="vr-qcols">
                <div className="vr-qcol">
                <span className="vr-menu__lab">Resolution</span>
                {QUALITY.map((q) => (
                  <button key={q.long} role="menuitemradio" aria-checked={quality === q.long} className={`vr-opt ${quality === q.long ? 'is-on' : ''}`} onClick={() => setQuality(q.long)}>
                    <span className="vr-opt__text">
                      <b>{q.label}</b>
                      <small>{q.desc}</small>
                    </span>
                    {quality === q.long && <Tick />}
                  </button>
                ))}
                </div>
                <div className="vr-qcol">
                <span className="vr-menu__lab">Frame rate</span>
                {PREVIEW_FPS.map((f) => (
                  <button key={f.fps} role="menuitemradio" aria-checked={pfps === f.fps} className={`vr-opt ${pfps === f.fps ? 'is-on' : ''}`} onClick={() => setPreviewFps(f.fps)}>
                    <span className="vr-opt__text">
                      <b>{f.fps} FPS</b>
                      <small>{f.desc}</small>
                    </span>
                    {pfps === f.fps && <Tick />}
                  </button>
                ))}
                </div>
                </div>
                <span className="vr-menu__note">Preview only — export uses its own resolution and frame rate.</span>
              </div>
            )}
          </div>
          <span className="vr-tsep" aria-hidden="true" />
          <button className={`vr-tbtn ${guides ? 'is-on' : ''}`} onClick={() => setGuides(!guides)} title="Safe area — title and action safe zones" aria-label="Safe area" aria-pressed={guides}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2.5" y="4.5" width="19" height="15" rx="2" />
              <rect x="6" y="8" width="12" height="8" rx="1" strokeDasharray="2 2" />
            </svg>
          </button>
          <button className={`vr-tbtn ${grid ? 'is-on' : ''}`} onClick={() => setGrid(!grid)} title="Guides — rule-of-thirds grid" aria-label="Guides" aria-pressed={grid}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2.5" y="4.5" width="19" height="15" rx="2" />
              <path d="M8.8 4.5v15M15.2 4.5v15M2.5 9.5h19M2.5 14.5h19" />
            </svg>
          </button>
          <div className="vr-vol">
            <button
              onClick={() => {
                const v = vol > 0 ? 0 : 1;
                setVol(v);
                engine.setVolume(v);
              }}
              title={vol > 0 ? 'Mute preview' : 'Unmute preview'}
              aria-label="Preview volume"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round">
                <path d="M11 5 6 9H2v6h4l5 4V5z" />
                {vol > 0 ? <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" /> : <path d="m16 9 6 6M22 9l-6 6" />}
              </svg>
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={vol}
              style={{ '--pct': `${vol * 100}%` }}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setVol(v);
                engine.setVolume(v);
              }}
              aria-label="Preview volume level"
            />
          </div>
          <button onClick={toggleFullscreen} title={fs ? 'Exit full screen (F / Esc)' : 'Full screen (F)'} className={`vr-tbtn ${fs ? 'is-on' : ''}`} aria-label="Full screen">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              {fs ? <path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3" /> : <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />}
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}
