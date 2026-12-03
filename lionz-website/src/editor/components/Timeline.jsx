import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import {
  useProject, useUI, getProject, getUI, update, setUI, checkpoint, clipDuration, clipEnd, trackAccepts, freeSlot, overlaps, projectDuration, toast, undo, redo,
} from '../store.js';
import { useTime, formatTC, formatShort, timeStore, FPS } from '../timeStore.js';
import { engine } from '../engine/engine.js';
import {
  select, addMedia, addTitle, addGenerated, applyEffect, applyTransition, addSplitClip, addMask, insertTrack, renameTrack, deleteTrack, splitAtPlayhead, splitAt, deleteClip, duplicateClip, detachAudio, copyClip, pasteClip, hasClipboard, deleteSelection, addTrack, setTrack, requireFeature, tier, setClip,
  clampTitles, canHostTitle, videoLayerFor, addEffectLayer,
} from '../actions.js';
import { VISUAL_KINDS } from '../store.js';
import { BACKGROUNDS, GEN_PALETTES, TITLE_TEMPLATES, effectById, transitionById, getMasks } from '../library.js';
import { importFiles } from '../engine/media.js';
import { vfxCards, loadVfxCards } from '../engine/vfx/index.js';
import { canUse } from '../features.js';
import { splitById, polyLabel } from '../splits.js';
import { DRAG_TYPE, dragState } from './Panels.jsx';
import { gradient } from '../../lib/color.js';

/** Playhead timecode in the timeline's top-left corner (reference layout). */
function CornerTime() {
  const t = useTime();
  return <span className="tl-corner__tc">{formatTC(t)}</span>;
}

export const HEAD_W = 140;
const RULER_H = 26;
const ROW_GAP = 4;
// Video rows are taller: clip name + a lane for its titles + its effect chips.
const TRACK_H = { text: 56, video: 56, audio: 56 }; // reference (MAXS) row heights
const rowH = (p, t) => (t.kind === 'audio' ? TRACK_H.audio : t.kind === 'text' ? TRACK_H.text : TRACK_H.video);
const SUB_H = 30; // Titles / Effects rows that sit above each Video row
const MEDIA_KINDS = new Set(['video', 'audio']);
const JUNCTION_PX = 22; // how close to a cut a transition must be dropped

const ZOOM_MIN = 0.2;
const ZOOM_MAX = 400;
const zoomToSlider = (z) => Math.round((Math.log(z / ZOOM_MIN) / Math.log(ZOOM_MAX / ZOOM_MIN)) * 1000);
const sliderToZoom = (v) => ZOOM_MIN * (ZOOM_MAX / ZOOM_MIN) ** (v / 1000);

function tickStep(zoom) {
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
  return steps.find((s) => s * zoom >= 70) || 600;
}

/** Adjacent clip pairs on a track (A ends where B starts). */
function junctions(clips, trackId) {
  const list = clips.filter((c) => c.trackId === trackId && !c.parentId).sort((a, b) => a.start - b.start);
  const out = [];
  for (let i = 1; i < list.length; i++) {
    if (Math.abs(clipEnd(list[i - 1]) - list[i].start) < 0.06) out.push({ a: list[i - 1], b: list[i], t: list[i].start });
  }
  return out;
}

/** What a panel drag would create, for drop previews. */
function dragInfo(payload) {
  if (!payload) return null;
  const p = getProject();
  if (payload.type === 'media') {
    const m = p.media.find((x) => x.id === payload.id);
    return m ? { kind: m.type, dur: m.type === 'image' ? 5 : m.duration, label: m.name } : null;
  }
  if (payload.type === 'title') return { kind: 'text', dur: 4, label: TITLE_TEMPLATES.find((t) => t.id === payload.id)?.name };
  if (payload.type === 'background') return { kind: 'generated', dur: 5, label: BACKGROUNDS.find((b) => b.id === payload.id)?.name };
  if (payload.type === 'transition') return { kind: 'transition', dur: payload.duration || 0.8, label: transitionById(payload.id)?.name };
  if (payload.type === 'effect') return { kind: 'effect', label: effectById(payload.id)?.name };
  if (payload.type === 'split') return { kind: 'split', dur: 5, label: splitById(payload.id)?.name || 'Split screen' };
  return null;
}

/* ------------------------------------------------------------------ */
function PlayheadHandle({ zoom }) {
  const t = useTime();
  return (
    <div className="tl-ph-handle" style={{ transform: `translateX(${t * zoom}px)` }}>
      <svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true">
        <path d="M1 2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v7l-6 7-6-7V2z" fill="#FF7FC8" />
      </svg>
    </div>
  );
}

function PlayheadLine({ zoom }) {
  const t = useTime();
  const ref = useRef(null);
  const [h, setH] = useState(null);
  const [sl, setSl] = useState(0);
  // Hide the line while it is scrolled under the sticky track headers (it would peek through their gaps).
  useEffect(() => {
    const sc = ref.current?.closest('.tl-scroll');
    if (!sc) return undefined;
    const on = () => setSl(sc.scrollLeft);
    on();
    sc.addEventListener('scroll', on, { passive: true });
    return () => sc.removeEventListener('scroll', on);
  }, []);
  // End exactly at the bottom of the last track (not in the empty space / scrollbar below it).
  useEffect(() => {
    const canvas = ref.current?.parentElement;
    if (!canvas) return undefined;
    const measure = () => {
      const rows = [...canvas.querySelectorAll(':scope > .tl-row:not(.tl-dropzone)')];
      const last = rows[rows.length - 1];
      if (!last) return;
      const bottom = last.offsetTop + last.offsetHeight;
      setH((old) => (old === bottom ? old : bottom));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(canvas);
    const mo = new MutationObserver(measure);
    mo.observe(canvas, { childList: true });
    return () => (ro.disconnect(), mo.disconnect());
  }, []);
  const hidden = t * zoom < sl - 1;
  return <div ref={ref} className="tl-ph-line" style={{ transform: `translateX(${HEAD_W + t * zoom}px)`, visibility: hidden ? 'hidden' : undefined, ...(h ? { bottom: 'auto', height: h } : null) }} />;
}

const MARKER_COLORS = ['#ff5a4f', '#4f8bff', '#dbff02', '#ffffff', '#ff9f43', '#3ddc97', '#5be0ff', '#a1a3a5'];

/** Marker flag on the ruler: click = jump, drag = move, right-click = menu. */
function Marker({ m, zoom, onMenu }) {
  const onPointerDown = (e) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const sx = e.clientX;
    let moved = false;
    const move = (ev) => {
      if (!moved && Math.abs(ev.clientX - sx) < 3) return;
      if (!moved) checkpoint();
      moved = true;
      const t = Math.max(0, m.t + (ev.clientX - sx) / zoom);
      update((d) => void (d.markers.find((x) => x.id === m.id).t = t), { history: false });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (!moved) engine.seek(m.t);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <b
      className="tl-marker"
      style={{ left: m.t * zoom, '--mc': m.color }}
      title={`${m.name || 'Marker'} · ${formatTC(m.t)} — right-click for options`}
      onPointerDown={onPointerDown}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onMenu(m.id, e.clientX, e.clientY);
      }}
    >
      <i />
      {m.name && zoom > 12 && <span className="tl-marker__name">{m.name}</span>}
    </b>
  );
}

function MarkerMenu({ menu, onClose }) {
  const marker = useProject((p) => p.markers.find((m) => m.id === menu.id));
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(marker?.name || '');
  const ref = useRef(null);
  const pos = useFloatingMenu(ref, menu, onClose);
  if (!marker) return null;
  const set = (patch) => update((d) => Object.assign(d.markers.find((x) => x.id === marker.id), patch));
  return (
    <div className="tkm tkm--marker" ref={ref} style={pos} role="menu" aria-label="Marker options" onContextMenu={(e) => e.preventDefault()}>
      <div className="tkm__head tkm__head--marker">
        <span className="tkm__dot" style={{ background: marker.color }} />
        <span className="tkm__title">{marker.name || 'Marker'}</span>
        <em>{formatTC(marker.t)}</em>
      </div>
      {renaming ? (
        <form
          className="tkm__rename"
          onSubmit={(e) => {
            e.preventDefault();
            set({ name: name.trim() });
            onClose();
          }}
        >
          <input autoFocus value={name} placeholder="Marker name" maxLength={40} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
          <button type="submit">Save</button>
        </form>
      ) : (
        <MenuItem icon={MI.rename} label="Rename" onClick={() => setRenaming(true)} />
      )}
      <div className="tkm__sep" />
      <div className="tkm__label">Color</div>
      <div className="tkm__swatches" role="radiogroup" aria-label="Marker color">
        {MARKER_COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={marker.color === c} className={marker.color === c ? 'is-active' : ''} style={{ '--sw': c }} onClick={() => set({ color: c })} aria-label={`Color ${c}`} />
        ))}
      </div>
      <div className="tkm__sep" />
      <MenuItem
        icon={MI.go}
        label="Go to marker"
        onClick={() => {
          engine.seek(marker.t);
          onClose();
        }}
      />
      <MenuItem
        icon={MI.del}
        label="Delete marker"
        danger
        onClick={() => {
          update((d) => void (d.markers = d.markers.filter((x) => x.id !== marker.id)));
          onClose();
        }}
      />
    </div>
  );
}

/** "00:05" ruler labels, like the reference (sub-second steps get a decimal). */
function rulerLabel(s) {
  const m = Math.floor(s / 60);
  const sec = Math.round((s - m * 60) * 10) / 10;
  const ss = Number.isInteger(sec) ? String(sec) : sec.toFixed(1);
  if (!m) return `${ss}S`;
  return sec ? `${m}M ${ss.padStart(2, '0')}S` : `${m}M`;
}

/**
 * Sections that need rendering for smooth playback (Filmora's render bar): transitions — at the start,
 * between clips or at the end — clip effects, effect layers, split screens, designed titles and AI passes.
 * Overlapping ranges are merged.
 */
export function renderSegments(p) {
  const segs = [];
  const add = (a, b) => b - a > 0.01 && segs.push([Math.max(0, a), b]);
  for (const c of p.clips) {
    const s = c.start;
    const e = clipEnd(c);
    if (c.transitionIn) {
      const a = s + Math.min(0, c.transitionIn.offset || 0);
      add(a, a + c.transitionIn.duration);
    }
    if (c.transitionOut) add(e - c.transitionOut.duration, e);
    for (const fx of c.effects || []) add(fx.start != null ? s + fx.start : s, fx.start != null ? s + fx.start + (fx.dur ?? e - s - fx.start) : e);
    if (c.kind === 'effect' || c.kind === 'mograph' || c.kind === 'split') add(s, e);
    if (c.kind === 'text' && c.text?.design) add(s, e);
    if (c.ai?.bg || c.ai?.reframe) add(s, e);
  }
  segs.sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const sg of segs) {
    const last = out[out.length - 1];
    if (last && sg[0] <= last[1] + 1e-3) last[1] = Math.max(last[1], sg[1]);
    else out.push([...sg]);
  }
  return out;
}

/** Thin bar along the top of the ruler: red = needs rendering, green = rendered (Render preview). */
function RenderBar({ zoom }) {
  // select the stable clips array, derive segments in a memo (a fresh array from a selector would loop React)
  const clips = useProject((p) => p.clips);
  const segs = useMemo(() => renderSegments({ clips }), [clips]);
  const rendered = useUI((u) => u.previewRender?.state === 'ready');
  if (!segs.length) return null;
  return (
    <div className="tl-renderbar" aria-hidden="true">
      {segs.map(([a, b]) => (
        <span key={`${a}-${b}`} className={rendered ? 'is-done' : ''} style={{ left: a * zoom, width: Math.max(2, (b - a) * zoom) }} title={rendered ? 'Rendered — plays smoothly' : 'Needs rendering — click Render in the preview bar for smooth playback'} />
      ))}
    </div>
  );
}

function Ruler({ zoom, width, markers, onMarkerMenu }) {
  const step = tickStep(zoom);
  const minor = step / 5;
  const ticks = [];
  for (let s = 0; s * zoom <= width; s += minor) {
    const major = Math.abs(s / step - Math.round(s / step)) < 1e-6;
    ticks.push(
      <i key={s.toFixed(3)} className={major ? 'is-major' : ''} style={{ left: s * zoom }}>
        {major && <span>{rulerLabel(s)}</span>}
      </i>,
    );
  }
  const scrub = (e) => {
    if (e.button !== 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const at = (x) => engine.seek(Math.max(0, (x - rect.left) / zoom));
    engine.pause();
    at(e.clientX);
    const move = (ev) => at(ev.clientX);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <div className="tl-ruler" style={{ width, '--minor': `${minor * zoom}px` }} onPointerDown={scrub}>
      <RenderBar zoom={zoom} />
      {ticks}
      {markers.map((m) => (
        <Marker key={m.id} m={m} zoom={zoom} onMenu={onMarkerMenu} />
      ))}
      <PlayheadHandle zoom={zoom} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/** Frames sampled across the clip, tiled at the track height (Filmora-style filmstrip). */
const stripUrls = new WeakMap();
function Filmstrip({ clip, media, zoom, width }) {
  const [frames, setFrames] = useState(() => vfxCards(media));
  useEffect(() => {
    if (frames) return;
    let live = true;
    loadVfxCards(media).then((f) => live && setFrames(f));
    return () => {
      live = false;
    };
  }, [media, frames]);
  if (!frames?.length) return null;
  const urls = frames.map((c) => {
    if (!stripUrls.has(c)) stripUrls.set(c, c.toDataURL('image/jpeg', 0.6));
    return stripUrls.get(c);
  });
  const tileW = Math.max(30, Math.round(40 * ((media.width || 16) / (media.height || 9))));
  const n = Math.min(80, Math.ceil(width / tileW));
  const step = Math.max(1, Math.ceil(n / 80));
  const dur = media.duration || 1;
  return (
    <span className="tl-strip" aria-hidden="true">
      {Array.from({ length: Math.ceil(n / step) }, (_, k) => {
        const i = k * step;
        const t = clip.in + ((i + 0.5) * tileW * (clip.speed || 1)) / zoom;
        const fi = Math.min(urls.length - 1, Math.max(0, Math.floor((t / dur) * urls.length)));
        return <img key={i} src={urls[fi]} alt="" style={{ left: i * tileW, width: tileW * step }} draggable={false} />;
      })}
    </span>
  );
}

/** Split Screen clip body: the layout repeated along the clip, each frame showing its slot's picture (or number). */
function SplitStrip({ clip, width }) {
  const media = useProject((p) => p.media);
  const tpl = splitById(clip.split?.tpl);
  if (!tpl) return null;
  const tileW = 64;
  const n = Math.min(60, Math.max(1, Math.ceil(width / tileW)));
  const tile = (
    <svg viewBox="0 0 160 90" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        {tpl.slots.map((poly, i) => (
          <clipPath key={i} id={`sp-${clip.id}-${i}`}>
            <polygon points={poly.map(([x, y]) => `${x * 160},${y * 90}`).join(' ')} />
          </clipPath>
        ))}
      </defs>
      {tpl.slots.map((poly, i) => {
        const m = media.find((x) => x.id === clip.split.slots?.[i]?.mediaId);
        const pts = poly.map(([x, y]) => `${x * 160},${y * 90}`).join(' ');
        const [lx, ly] = polyLabel(poly);
        return (
          <g key={i}>
            <polygon points={pts} fill="#2b2547" />
            {m?.thumb && <image href={m.thumb} x="0" y="0" width="160" height="90" preserveAspectRatio="xMidYMid slice" clipPath={`url(#sp-${clip.id}-${i})`} />}
            <polygon points={pts} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" />
            {!m && (
              <text x={lx * 160} y={ly * 90 + 5} textAnchor="middle" fontSize="15" fontWeight="600" fill="#cfc4ff">
                {i + 1}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
  return (
    <span className="tl-strip tl-strip--split" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="tl-strip__tile" style={{ left: i * tileW, width: tileW }}>
          {tile}
        </span>
      ))}
    </span>
  );
}

function ClipView({ clip, track, zoom, media, selected, joinedIn, titles, selectedId }) {
  const dur = clipDuration(clip);
  const w = Math.max(6, dur * zoom);
  const local = useTime() - clip.start;
  const kfs = Object.entries(clip.keyframes || {}).flatMap(([k, a]) => (a || []).map((f) => ({ k, t: f.t })));

  // Filmora: a video clip carries its own sound as a waveform band under the filmstrip until it's detached.
  const videoWave = clip.kind === 'video' && !!media?.waveform && media.hasAudio !== false && !clip.audioDetached;
  // Video clips that still carry their own sound get a speaker toggle (mute without detaching).
  const ownAudio = clip.kind === 'video' && media?.hasAudio === true && !clip.audioDetached;
  let bg;
  if (clip.kind === 'video' || clip.kind === 'image') bg = media?.thumb ? { backgroundImage: `url(${media.thumb})` } : undefined;
  else if (clip.kind === 'generated') bg = { background: gradient((GEN_PALETTES[clip.gen?.palette] || GEN_PALETTES.aurora).slice(0, 4), '90deg') };
  else if (clip.kind === 'color') bg = { background: clip.gen?.color };

  const onPointerDown = (e, mode) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const group = getUI().multiSel || [];
    if (mode === 'move' && group.length > 1 && group.includes(clip.id)) return groupDrag(e, group);
    select(clip.id);
    if (track.locked) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const orig = structuredClone(clip);
    const p0 = getProject();
    const kids = p0.clips.filter((c) => c.parentId === clip.id).map((c) => ({ id: c.id, start: c.start }));
    const mediaDur = media?.duration ?? Infinity;
    const snapOn = getUI().snapping;
    const pts = [0, timeStore.get().t, ...p0.clips.filter((c) => c.id !== clip.id && c.parentId !== clip.id && !c.parentId).flatMap((c) => [c.start, clipEnd(c)]), ...p0.markers.map((m) => m.t)];
    const carryKids = (p, c) => {
      const dt = c.start - orig.start;
      for (const k of kids) {
        const ch = p.clips.find((x) => x.id === k.id);
        if (ch) {
          ch.start = k.start + dt;
          ch.trackId = c.trackId;
        }
      }
    };
    const snap = (v) => {
      if (!snapOn) return v;
      const th = 8 / zoom;
      let best = v;
      let bd = th;
      for (const p of pts) {
        const d = Math.abs(p - v);
        if (d < bd) {
          bd = d;
          best = p;
        }
      }
      return best;
    };
    let started = false;
    const onMove = (ev) => {
      if (!started) {
        if (Math.abs(ev.clientX - sx) < 3 && Math.abs(ev.clientY - sy) < 3) return;
        started = true;
        checkpoint();
        document.body.classList.add('is-dragging');
      }
      const d = (ev.clientX - sx) / zoom;
      update(
        (p) => {
          const c = p.clips.find((x) => x.id === clip.id);
          if (!c) return false;
          if (mode === 'move') {
            let ns = Math.max(0, orig.start + d);
            const s1 = snap(ns);
            const s2 = snap(ns + dur) - dur;
            ns = Math.abs(s1 - ns) <= Math.abs(s2 - ns) ? s1 : s2;
            c.start = Math.max(0, ns);
            const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-track]');
            const target = el && p.tracks.find((t) => t.id === el.dataset.track);
            if (target && trackAccepts(target, c.kind) && !target.locked) c.trackId = target.id;
            carryKids(p, c); // titles ride along with their clip
          } else if (mode === 'left') {
            const sp = orig.speed || 1;
            let dd = d;
            if (MEDIA_KINDS.has(c.kind)) dd = Math.max(dd, -orig.in / sp);
            dd = Math.max(dd, -orig.start);
            dd = Math.min(dd, dur - 0.1);
            const ns = snap(orig.start + dd);
            dd = ns - orig.start;
            c.start = orig.start + dd;
            c.in = orig.in + dd * sp;
            // Keep time-ranged effects at the same place on the timeline.
            c.effects = orig.effects.map((fx) => (fx.start == null ? fx : { ...fx, start: fx.start - dd })).filter((fx) => fx.start == null || fx.start + (fx.dur ?? 0) > 0.05);
            c.effects.forEach((fx) => {
              if (fx.start != null && fx.start < 0) {
                fx.dur = (fx.dur ?? 0) + fx.start;
                fx.start = 0;
              }
            });
          } else {
            const sp = orig.speed || 1;
            let ne = snap(clipEnd(orig) + d);
            ne = Math.max(orig.start + 0.1, ne);
            let out = orig.in + (ne - orig.start) * sp;
            if (MEDIA_KINDS.has(c.kind)) out = Math.min(out, mediaDur);
            c.out = out;
          }
        },
        { history: false },
      );
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.classList.remove('is-dragging');
      if (!started) return;
      const p = getProject();
      const c = p.clips.find((x) => x.id === clip.id);
      if (c && overlaps(p.clips, c.trackId, c.start, clipDuration(c), c.id)) {
        if (mode === 'move') {
          const s = freeSlot(p.clips, c.trackId, c.start, clipDuration(c), c.id);
          update((d) => {
            const x = d.clips.find((y) => y.id === c.id);
            x.start = s;
            carryKids(d, x);
          }, { history: false });
        } else {
          update((d) => {
            const x = d.clips.findIndex((y) => y.id === c.id);
            d.clips[x] = orig;
          }, { history: false });
          toast('Clips can’t overlap on the same track', 'Move the neighbouring clip first, or use another track.');
        }
      }
      if (mode !== 'move' && kids.length) clampTitles(clip.id); // keep titles inside the trimmed clip
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  /** Drag a Ctrl+A / multi selection: every selected clip (and its titles) moves by the same amount. */
  const groupDrag = (e, ids) => {
    const sx = e.clientX;
    const p0 = getProject();
    const set = new Set(ids);
    const origs = p0.clips.filter((c) => set.has(c.id) || set.has(c.parentId)).map((c) => ({ id: c.id, start: c.start }));
    const minStart = Math.min(...origs.map((o) => o.start));
    let started = false;
    const onMove = (ev) => {
      if (!started) {
        if (Math.abs(ev.clientX - sx) < 3) return;
        started = true;
        checkpoint();
        document.body.classList.add('is-dragging');
      }
      const d = Math.max(-minStart, (ev.clientX - sx) / zoom);
      update((p) => {
        for (const o of origs) {
          const c = p.clips.find((x) => x.id === o.id);
          if (c) c.start = o.start + d;
        }
      }, { history: false });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.classList.remove('is-dragging');
      if (!started) return;
      const p = getProject();
      const clash = p.clips.some((c) => set.has(c.id) && p.clips.some((o) => !set.has(o.id) && !o.parentId && o.trackId === c.trackId && o.start < clipEnd(c) - 1e-6 && clipEnd(o) > c.start + 1e-6));
      if (clash) {
        update((q) => {
          for (const o of origs) {
            const c = q.clips.find((x) => x.id === o.id);
            if (c) c.start = o.start;
          }
        }, { history: false });
        toast('Clips can’t overlap on the same track', 'The selection went back to where it was.');
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      className={`tl-clip tl-clip--${clip.kind} ${selected ? 'is-selected' : ''} ${clip.muted ? 'is-muted' : ''} ${videoWave ? 'has-wave' : ''} ${ownAudio ? 'has-mute' : ''}`}
      style={{ left: clip.start * zoom, width: w, ...bg }}
      data-clip={clip.id}
      onPointerDown={(e) => onPointerDown(e, 'move')}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        select(clip.id);
        setUI({ clipMenu: { id: clip.id, x: e.clientX, y: e.clientY } });
      }}
      title={`${clip.name || clip.kind} · ${formatShort(dur)}`}
    >
      {(clip.kind === 'audio' || videoWave) && (
        <span
          className={`tl-clip__wave ${clip.kind === 'video' ? 'tl-clip__wave--mini' : ''}`}
          style={{
            WebkitMaskImage: `url(${media.waveform})`,
            maskImage: `url(${media.waveform})`,
            WebkitMaskSize: `${(media.duration * zoom) / clip.speed}px 100%`,
            maskSize: `${(media.duration * zoom) / clip.speed}px 100%`,
            WebkitMaskPosition: `${(-clip.in * zoom) / clip.speed}px 0`,
            maskPosition: `${(-clip.in * zoom) / clip.speed}px 0`,
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
          }}
        />
      )}
      {clip.kind === 'video' && media && <Filmstrip clip={clip} media={media} zoom={zoom} width={w} />}
      {clip.kind === 'split' && <SplitStrip clip={clip} width={w} />}
      {ownAudio && (
        <button
          type="button"
          className={`tl-clip__mute ${clip.muted ? 'is-muted' : ''}`}
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            const m = !clip.muted;
            setClip(clip.id, (c) => void (c.muted = m));
            toast(m ? 'Clip audio muted' : 'Clip audio on', m ? 'The video keeps playing silently. Click the speaker again to bring the sound back.' : 'The clip’s original sound is playing again.');
          }}
          title={clip.muted ? 'Unmute this clip’s audio' : 'Mute this clip’s audio (the video is kept)'}
          aria-label={clip.muted ? 'Unmute clip audio' : 'Mute clip audio'}
          aria-pressed={!!clip.muted}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2.5 6.2h2.3L8 3.5v9L4.8 9.8H2.5z" fill="currentColor" stroke="none" />
            {clip.muted ? <path d="M10.5 6.2l3.3 3.6M13.8 6.2l-3.3 3.6" /> : <path d="M10.5 5.8a3 3 0 0 1 0 4.4M12.2 4.2a5.4 5.4 0 0 1 0 7.6" />}
          </svg>
        </button>
      )}
      {(clip.kind === 'video' || clip.kind === 'image' || clip.kind === 'audio' || clip.kind === 'split' || clip.kind === 'text') && w > 64 && <span className="tl-clip__dur">{formatShort(dur)}</span>}
      <span className="tl-clip__sheen" />
      {(clip.kind === 'text' || clip.kind === 'effect' || clip.kind === 'mograph') && (
        <span className={`tlr-tile tlr-tile--${clip.kind}`} aria-hidden="true">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            {clip.kind === 'text' ? (
              <path d="M3.5 3.5h9M8 3.5V13" />
            ) : clip.kind === 'effect' ? (
              <>
                <circle cx="6" cy="6.5" r="3.4" />
                <circle cx="10" cy="6.5" r="3.4" />
                <circle cx="8" cy="10" r="3.4" />
              </>
            ) : (
              <path d="M8 2.2c.3 2.4 1.2 3.3 3.6 3.6-2.4.3-3.3 1.2-3.6 3.6-.3-2.4-1.2-3.3-3.6-3.6 2.4-.3 3.3-1.2 3.6-3.6z" />
            )}
          </svg>
        </span>
      )}
      <span className="tl-clip__label">
        {clip.kind === 'audio' && (
          <i className="tlr-atile" aria-hidden="true">
            <svg viewBox="0 0 16 16" fill="currentColor">
              <path d="M6 12.2V4.2l7-1.6v8.2a1.9 1.9 0 1 1-1.4-1.83V5.1L7.4 6.1v6.1a1.9 1.9 0 1 1-1.4-1.83z" />
            </svg>
          </i>
        )}
        {clip.kind === 'audio' || clip.kind === 'video' || clip.kind === 'image' ? (clip.name || '').replace(/\.[a-z0-9]{2,4}$/i, '') : clip.kind === 'text' ? clip.text?.content.replace(/\n/g, ' ') : clip.kind === 'effect' ? `Filter : ${clip.name}` : clip.kind === 'mograph' ? `Motion : ${clip.name}` : clip.name}
      </span>
      <span className="tl-clip__badges">
        {clip.speed !== 1 && <i>{clip.speed}×</i>}
        {clip.rect && <i>▦</i>}
        {clip.ai?.bg && <i>✦ BG</i>}
        {getMasks(clip).length > 0 && <i title="Masked">◑ {getMasks(clip).length}</i>}
      </span>
      {/* Effects applied to this clip, shown by name */}
      {clip.effects.length > 0 && clip.kind !== 'audio' && (
        <span className="tl-fx-row">
          {clip.effects.map((fx) => (
            <span
              key={fx.id}
              className="tl-fx"
              title={`${effectById(fx.type)?.name} · ${Math.round((fx.amount ?? 1) * 100)}% — click to edit in the Inspector`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => select(clip.id)}
            >
              ✦ {effectById(fx.type)?.name}
              <button
                className="tl-fx__x"
                title="Remove effect"
                onClick={(e) => {
                  e.stopPropagation();
                  setClip(clip.id, (c) => void (c.effects = c.effects.filter((x) => x.id !== fx.id)));
                }}
              >
                ×
              </button>
            </span>
          ))}
        </span>
      )}
      <button
        className="tl-clip__del"
        title="Delete clip (Del)"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          deleteClip(clip.id);
        }}
      >
        ×
      </button>
      {clip.transitionIn && !joinedIn && <span className="tl-tr tl-tr--in" style={{ width: Math.max(8, clip.transitionIn.duration * zoom) }} title={transitionById(clip.transitionIn.type)?.name} />}
      {clip.transitionOut && <span className="tl-tr tl-tr--out" style={{ width: Math.max(8, clip.transitionOut.duration * zoom) }} title={transitionById(clip.transitionOut.type)?.name} />}
      {kfs.map((f, i) => (
        <b key={i} className={`tl-kf ${Math.abs(f.t - local) < 0.05 ? 'is-on' : ''}`} style={{ left: f.t * zoom - 4 }} />
      ))}
      <span className="tl-handle tl-handle--l" onPointerDown={(e) => onPointerDown(e, 'left')} />
      <span className="tl-handle tl-handle--r" onPointerDown={(e) => onPointerDown(e, 'right')} />
    </div>
  );
}

/** A title in the Titles row, tied to the video clip below it. Drag to move (within that clip), drag ends to resize. */
function TitleBar({ title: ch, host, zoom, selected, locked }) {
  const hs = host.start;
  const he = clipEnd(host);
  const left = ch.start * zoom;
  const w = Math.max(10, clipDuration(ch) * zoom);
  const onDown = (e, mode) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    select(ch.id);
    if (locked) return;
    const sx = e.clientX;
    const o = { start: ch.start, in: ch.in, out: ch.out };
    const dur = o.out - o.in;
    let started = false;
    const move = (ev) => {
      if (!started) {
        if (Math.abs(ev.clientX - sx) < 3) return;
        started = true;
        checkpoint();
        document.body.classList.add('is-dragging');
      }
      const d = (ev.clientX - sx) / zoom;
      update(
        (p) => {
          const c = p.clips.find((x) => x.id === ch.id);
          if (!c) return false;
          if (mode === 'move') c.start = Math.min(Math.max(o.start + d, hs), he - dur);
          else if (mode === 'l') {
            const ns = Math.min(Math.max(o.start + d, hs), o.start + dur - 0.3);
            c.start = ns;
            c.out = o.out - (ns - o.start);
          } else {
            const ne = Math.min(Math.max(o.start + dur + d, o.start + 0.3), he);
            c.out = o.in + (ne - o.start);
          }
        },
        { history: false },
      );
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('is-dragging');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const label = ch.text?.content.replace(/\n/g, ' ') || ch.name;
  return (
    <div className={`tl-title ${selected ? 'is-selected' : ''}`} style={{ left, width: w }} onPointerDown={(e) => onDown(e, 'move')} title={`${ch.name}: “${label}” · ${formatShort(clipDuration(ch))}`}>
      <span className="tl-title__text">
        <b>T</b> {ch.name} <em>{label}</em>
      </span>
      <button
        className="tl-title__x"
        title="Delete title"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          deleteClip(ch.id);
        }}
      >
        ×
      </button>
      <span className="tl-title__h tl-title__h--l" onPointerDown={(e) => onDown(e, 'l')} />
      <span className="tl-title__h tl-title__h--r" onPointerDown={(e) => onDown(e, 'r')} />
    </div>
  );
}

/** An effect in the Effects row, tied to the video clip below it. Drag to move, drag ends to resize. */
function EffectBar({ fx, host, zoom, selected, locked, row }) {
  const def = effectById(fx.type);
  const cd = clipDuration(host);
  const fs = Math.min(fx.start ?? 0, cd);
  const fd = Math.max(0.1, Math.min(fx.dur ?? cd, cd - fs));
  const onDown = (e, mode) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    select(host.id);
    setUI({ selectedFx: fx.id });
    if (locked) return;
    const sx = e.clientX;
    let started = false;
    const move = (ev) => {
      if (!started) {
        if (Math.abs(ev.clientX - sx) < 3) return;
        started = true;
        checkpoint();
        document.body.classList.add('is-dragging');
      }
      const d = (ev.clientX - sx) / zoom;
      update(
        (p) => {
          const c = p.clips.find((x) => x.id === host.id);
          const f = c?.effects.find((x) => x.id === fx.id);
          if (!f) return false;
          if (mode === 'move') f.start = +Math.min(Math.max(0, fs + d), cd - fd).toFixed(3);
          else if (mode === 'l') {
            const ns = Math.min(Math.max(0, fs + d), fs + fd - 0.2);
            f.start = +ns.toFixed(3);
            f.dur = +(fd - (ns - fs)).toFixed(3);
          } else f.dur = +Math.min(Math.max(0.2, fd + d), cd - fs).toFixed(3);
        },
        { history: false },
      );
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('is-dragging');
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <div
      className={`tl-fxbar ${selected ? 'is-selected' : ''} ${row ? 'is-row2' : ''}`}
      style={{ left: (host.start + fs) * zoom, width: Math.max(10, fd * zoom), '--fx-a': def?.swatch?.[0], '--fx-b': def?.swatch?.[1] }}
      onPointerDown={(e) => onDown(e, 'move')}
      title={`${def?.name} on ${host.name || 'clip'} · ${formatShort(fd)} · ${Math.round(fx.amount * 100)}%`}
    >
      <span className="tl-title__text">✦ {def?.name}</span>
      <button
        className="tl-title__x"
        title="Remove effect"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setClip(host.id, (c) => void (c.effects = c.effects.filter((x) => x.id !== fx.id)));
        }}
      >
        ×
      </button>
      <span className="tl-title__h tl-title__h--l" onPointerDown={(e) => onDown(e, 'l')} />
      <span className="tl-title__h tl-title__h--r" onPointerDown={(e) => onDown(e, 'r')} />
    </div>
  );
}

/** Transition shown centred on the cut between two clips. */
function JunctionChip({ j, zoom, selected }) {
  const tr = j.b.transitionIn;
  const def = transitionById(tr.type);
  const off = Math.min(0, tr.offset || 0);
  const w = Math.max(14, tr.duration * zoom);
  const [drag, setDrag] = useState(null);
  /** mode: 'move' (position) · 'l' / 'r' (length from either edge). Filmora-style direct editing. */
  const start = (e, mode) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    select(j.b.id);
    checkpoint();
    const sx = e.clientX;
    const o0 = off;
    const d0 = tr.duration;
    const prevDur = clipDuration(j.a);
    const nextDur = clipDuration(j.b);
    const move = (ev) => {
      const dt = (ev.clientX - sx) / zoom;
      let o = o0;
      let d = d0;
      if (mode === 'move') {
        o = o0 + dt;
        if (Math.abs(o + d / 2) * zoom < 6) o = -d / 2; // snap: centred on the cut
      } else if (mode === 'l') {
        o = o0 + dt;
        d = d0 - dt;
      } else d = d0 + dt;
      d = Math.max(0.2, Math.min(d, 5));
      o = Math.max(-Math.min(d, prevDur), Math.min(0, o));
      if (o + d > nextDur) d = Math.max(0.2, nextDur - o);
      setClip(j.b.id, (c) => void (c.transitionIn = { ...c.transitionIn, offset: +o.toFixed(3), duration: +d.toFixed(3) }), { history: false });
      setDrag({ o, d });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('is-dragging');
      setDrag(null);
    };
    document.body.classList.add('is-dragging');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const info = drag || { o: off, d: tr.duration };
  return (
    <div
      className={`tl-junction tl-tx ${selected ? 'is-selected' : ''} ${drag ? 'is-dragging' : ''}`}
      style={{ left: (j.t + off) * zoom, width: w }}
      title={`${def?.name} · ${tr.duration.toFixed(2)}s — drag to move, drag the edges to change its length, double-click for transitions`}
      onPointerDown={(e) => start(e, 'move')}
      onDoubleClick={() => setUI({ panel: 'transitions' })}
    >
      <span className="tl-tx__l" onPointerDown={(e) => start(e, 'l')} />
      <span className="tl-junction__icon" aria-hidden="true">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 13.5 13.5 2.5" />
          <rect x="2.5" y="2.5" width="11" height="11" rx="2" />
          <path d="M2.5 13.5h5l6-6" fill="currentColor" fillOpacity=".35" stroke="none" />
        </svg>
      </span>
      {w > 86 && <span className="tl-junction__name">{def?.name}</span>}
      <span className="tl-tx__r" onPointerDown={(e) => start(e, 'r')} />
      {drag && (
        <span className="tl-tx__tip">
          {info.d.toFixed(2)}s · {info.o > -0.005 ? 'starts at the cut' : Math.abs(info.o + info.d / 2) < 0.01 ? 'centred' : `starts ${(-info.o).toFixed(2)}s before`}
        </span>
      )}
      <button
        className="tl-junction__x"
        title="Remove transition"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setClip(j.b.id, (c) => void (c.transitionIn = null));
        }}
      >
        ×
      </button>
    </div>
  );
}

/** Switch the Inspector tab and bring a section into view (by its heading text). */
function openInspectorSection(tab, heading) {
  setUI({ inspTab: tab });
  setTimeout(() => {
    const el = [...document.querySelectorAll('.inspector .ri-sec__head, .inspector .insp-sec__head, .inspector h3, .inspector header')].find((h) => h.textContent.trim().toLowerCase().startsWith(heading.toLowerCase()));
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 60);
}

/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Timeline tools (Filmora-style): Select · Blade · Hand · Zoom · Track Select Forward */
/* ------------------------------------------------------------------ */
export const TOOLS = [
  { id: 'select', name: 'Select', key: 'V', icon: <path d="M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.13 1.58a2 2 0 0 0-1.43 1.43l-1.58 6.13a.5.5 0 0 1-.95.06z" />, hint: 'Select, move and trim clips' },
  {
    id: 'blade',
    name: 'Blade (Cut)',
    key: 'C',
    icon: (
      <>
        <circle cx="6" cy="6" r="3" />
        <circle cx="6" cy="18" r="3" />
        <path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12" />
      </>
    ),
    hint: 'Click a clip to cut it at that point',
  },
  {
    id: 'hand',
    name: 'Hand',
    key: 'H',
    icon: <path d="M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />,
    hint: 'Drag to scroll the timeline',
  },
  {
    id: 'zoom',
    name: 'Zoom',
    key: 'Z',
    icon: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m21 21-4.3-4.3M11 8v6M8 11h6" />
      </>
    ),
    hint: 'Click to zoom in · Alt+click to zoom out',
  },
  {
    id: 'trackfwd',
    name: 'Track Select Forward',
    key: 'A',
    icon: <path d="M3 12h13M12 7l5 5-5 5M21 4v16" />,
    hint: 'Click to select every clip from that point on · Shift = this track only',
  },
];
export const toolById = (id) => TOOLS.find((t) => t.id === id) || TOOLS[0];
export function setTool(id) {
  const t = toolById(id);
  setUI({ tool: t.id, toolMenu: false });
}

const Ico = ({ children }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

/**
 * Grid button → every timeline tool (edit actions, tracks, zoom, snapping).
 * Cursor button → the pointer tools (Select · Blade/Cut · Hand · Zoom · Track Select Forward).
 */
function ToolPicker({ snapping, actions }) {
  const tool = useUI((u) => u.tool || 'select');
  const raw = useUI((u) => u.toolMenu);
  const open = raw === true ? 'pointer' : raw || null; // 'all' | 'pointer' | null
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e) => !ref.current?.contains(e.target) && setUI({ toolMenu: false });
    const esc = (e) => e.key === 'Escape' && setUI({ toolMenu: false });
    window.addEventListener('pointerdown', out, true);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', out, true);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  const cur = toolById(tool);
  const toggle = (m) => setUI({ toolMenu: open === m ? false : m });
  const run = (fn) => () => {
    setUI({ toolMenu: false });
    fn();
  };
  return (
    <span className="tlr-toolpick" ref={ref}>
      <TB title="All timeline tools" on={open === 'all'} onClick={() => toggle('all')}>
        <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
      </TB>
      <TB title={`Pointer tools — now: ${cur.name} (${cur.key})`} on onClick={() => toggle('pointer')}>
        {cur.icon}
      </TB>
      {open === 'pointer' && (
        <div className="tlr-toolmenu" role="menu" aria-label="Pointer tools">
          <div className="tlr-toolmenu__head">Pointer tools</div>
          {TOOLS.map((t) => (
            <button key={t.id} type="button" role="menuitemradio" aria-checked={tool === t.id} className={`tlr-toolmenu__item ${tool === t.id ? 'is-on' : ''}`} onClick={() => setTool(t.id)} title={t.hint}>
              <Ico>{t.icon}</Ico>
              <span>{t.name}</span>
              <kbd>{t.key}</kbd>
            </button>
          ))}
        </div>
      )}
      {open === 'all' && (
        <div className="tlr-toolmenu tlr-toolmenu--all" role="menu" aria-label="All timeline tools">
          <div className="tlr-toolmenu__head">Timeline tools</div>
          {actions.map((a, i) =>
            a === '-' ? (
              <div key={`sep${i}`} className="tlr-toolmenu__sep" />
            ) : (
              <button key={a.label} type="button" role="menuitem" className="tlr-toolmenu__item" disabled={a.disabled} onClick={run(a.onClick)} title={a.disabled ? a.why || 'Select a clip first' : a.label}>
                <Ico>{a.icon}</Ico>
                <span>{a.label}</span>
                {a.key && <kbd>{a.key}</kbd>}
              </button>
            ),
          )}
          <div className="tlr-toolmenu__sep" />
          <button type="button" role="menuitemcheckbox" aria-checked={!!snapping} className="tlr-toolmenu__item" onClick={() => setUI({ snapping: !snapping })}>
            <Ico>
              <path d="M6 3v7a6 6 0 0 0 12 0V3M6 7h4M14 7h4" />
            </Ico>
            <span>Magnetic snapping</span>
            <i className={`stg__switch ${snapping ? 'is-on' : ''}`} />
          </button>
        </div>
      )}
    </span>
  );
}

function TB({ title, onClick, on, disabled, children }) {
  return (
    <button className={`tlr-btn ${on ? 'is-on' : ''}`} onClick={onClick} disabled={disabled} title={title} aria-label={title}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

export default function Timeline() {
  const p = useProject();
  const zoom = useUI((u) => u.zoom);
  const snapping = useUI((u) => u.snapping);
  const selectedId = useUI((u) => u.selectedId);
  const multiSel = useUI((u) => u.multiSel);
  const tlHeight = useUI((u) => u.tlHeight);
  useUI((u) => u.version);
  const scroller = useRef(null);
  const [vw, setVw] = useState(1200);
  const [hover, setHover] = useState(null); // drop preview
  const [markerMenu, setMarkerMenu] = useState(null);
  const fxSel = useUI((u) => u.selectedFx);
  const closeMarkerMenu = useCallback(() => setMarkerMenu(null), []);
  const T = tier();

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setVw(e.contentRect.width));
    ro.observe(scroller.current);
    return () => ro.disconnect();
  }, []);

  // Keep the playhead in view during playback
  useEffect(
    () =>
      timeStore.subscribe(() => {
        const { t, playing } = timeStore.get();
        const el = scroller.current;
        if (!playing || !el) return;
        const x = HEAD_W + t * zoomRef.current;
        if (x > el.scrollLeft + el.clientWidth - 80) el.scrollLeft = x - HEAD_W - 120;
        else if (x < el.scrollLeft + HEAD_W) el.scrollLeft = Math.max(0, x - HEAD_W - 40);
      }),
    [],
  );
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  // Clear drop preview when any drag ends
  useEffect(() => {
    const clear = () => setHover(null);
    window.addEventListener('dragend', clear);
    window.addEventListener('drop', clear);
    return () => {
      window.removeEventListener('dragend', clear);
      window.removeEventListener('drop', clear);
    };
  }, []);

  const total = projectDuration(p);
  // Content width: the edit plus a short drop zone after it (was 20 s of empty timeline — a big blank gap when scrolled).
  const width = Math.max(vw - HEAD_W - 20, Math.ceil(total * zoom + Math.min(240, Math.max(80, (vw - HEAD_W) * 0.25))));

  /* ---- drag & drop ---- */
  const timeAt = (e, laneEl) => Math.max(0, (e.clientX - laneEl.getBoundingClientRect().left) / zoom);

  const nearestJunction = (trackId, t) => {
    let best = null;
    for (const j of junctions(getProject().clips, trackId)) {
      const d = Math.abs(j.t - t) * zoom;
      if (d <= JUNCTION_PX && (!best || d < best.d)) best = { ...j, d };
    }
    return best;
  };

  const clipAt = (trackId, t) => getProject().clips.find((c) => !c.parentId && c.trackId === trackId && t >= c.start && t < clipEnd(c));

  const onLaneDragOver = (e, track, sub = 'main') => {
    const hasFiles = e.dataTransfer.types.includes('Files');
    if (!e.dataTransfer.types.includes(DRAG_TYPE) && !hasFiles) return;
    e.preventDefault();
    const t = timeAt(e, e.currentTarget);
    const info = hasFiles ? { kind: 'files', dur: 0 } : dragInfo(dragState.current);
    if (!info) return;
    let next;
    if (info.kind === 'transition') {
      const j = track.kind === 'video' && nearestJunction(track.id, t);
      if (j) next = { trackId: track.id, mode: 'junction', t: j.t, dur: Math.min(info.dur, clipDuration(j.b) / 2) };
      else {
        const c = clipAt(track.id, t);
        next = c && c.kind !== 'audio' ? { trackId: track.id, mode: 'clip', clipId: c.id, edge: t - c.start < clipDuration(c) / 2 ? 'in' : 'out' } : { trackId: track.id, mode: 'invalid', t };
      }
    } else if (info.kind === 'effect' || info.kind === 'text' || info.kind === 'split') {
      const c = clipAt(track.id, t);
      if (info.kind === 'effect' && c && VISUAL_KINDS.has(c.kind)) {
        // Onto footage → the effect attaches to that clip.
        next = { trackId: track.id, mode: 'clip', clipId: c.id };
      } else {
        // Otherwise it becomes its own layer in the Video section — preview exactly where videoLayerFor() will put it.
        const dur = info.kind === 'text' || info.kind === 'split' ? info.dur : 4;
        const sim = structuredClone(getProject());
        const before = new Set(sim.tracks.map((x) => x.id));
        const { track: dest, created, dur: fitDur } = videoLayerFor(sim, track.id, t, dur);
        const label = `${info.kind === 'text' ? 'T' : info.kind === 'split' ? '▦' : '✦'} ${info.label}`;
        if (created) {
          // The new layer is inserted directly above this track (or above V1 when dropped on audio).
          const idx = sim.tracks.indexOf(dest);
          const below = sim.tracks.slice(idx + 1).find((x) => before.has(x.id));
          next = { trackId: below?.id || track.id, mode: 'newtrack', t, dur: fitDur, label, layerName: dest.name, kind: info.kind };
        } else next = { trackId: dest.id, mode: 'ghost', t, dur: fitDur, label, kind: info.kind };
      }
    } else if (info.kind === 'files') {
      next = { trackId: track.id, mode: 'line', t };
    } else {
      const ok = trackAccepts(track, info.kind);
      let s = t;
      if (ok && getUI().snapping) {
        const pts = [0, timeStore.get().t, ...getProject().clips.filter((c) => c.trackId === track.id).flatMap((c) => [c.start, clipEnd(c)])];
        for (const pt of pts) if (Math.abs(pt - t) * zoom < 10) s = pt;
      }
      if (ok) s = freeSlot(getProject().clips, track.id, s, info.dur);
      next = { trackId: track.id, mode: ok ? 'ghost' : 'invalid', t: s, dur: info.dur, label: info.label };
    }
    next.sub ||= sub;
    e.dataTransfer.dropEffect = next.mode === 'invalid' ? 'none' : 'copy';
    setHover((h) => (h && h.trackId === next.trackId && h.sub === next.sub && h.mode === next.mode && Math.abs((h.t ?? 0) - (next.t ?? 0)) < 1e-3 && h.clipId === next.clipId && h.edge === next.edge ? h : next));
  };

  const onLaneDrop = async (e, track, sub = 'main') => {
    const hasFiles = e.dataTransfer.files.length > 0;
    const raw = e.dataTransfer.getData(DRAG_TYPE);
    if (!hasFiles && !raw) return;
    e.preventDefault();
    const h = hover;
    setHover(null);
    const t = timeAt(e, e.currentTarget);
    if (hasFiles) {
      const made = await importFiles(e.dataTransfer.files);
      let at = t;
      for (const m of made) {
        const id = addMedia(m.id, { trackId: trackAccepts(track, m.type) ? track.id : undefined, start: at });
        const c = getProject().clips.find((x) => x.id === id);
        if (c && c.trackId === track.id) at = clipEnd(c);
      }
      return;
    }
    const d = JSON.parse(raw);
    // Resolve targets from the drop position itself (not the hover preview), so drops always land.
    if (d.type === 'transition') {
      const j = track.kind === 'video' && nearestJunction(track.id, t);
      const c = !j && clipAt(track.id, t);
      if (j) {
        applyTransition(j.b.id, d.id, 'in', d.duration || 0.8);
        select(j.b.id);
      } else if (c && c.kind !== 'audio') {
        applyTransition(c.id, d.id, t - c.start < clipDuration(c) / 2 ? 'in' : 'out', d.duration || 0.8);
        select(c.id);
      } else toast('Drop transitions between two clips', 'Or onto the start / end of a single clip.');
      return;
    }
    if (d.type === 'split') {
      // The template becomes its own Split Screen clip here — existing clips are left alone.
      addSplitClip(d.id, { trackId: track.id, start: t });
      return;
    }
    if (d.type === 'effect') {
      // Onto a video/image clip → attaches to it. Anywhere else → becomes an effect layer on a video track.
      const c = clipAt(track.id, t);
      if (c && VISUAL_KINDS.has(c.kind)) {
        applyEffect(c.id, d.id, String(d.id).startsWith('vfx:') ? { at: t, o: d.o } : {});
        select(c.id);
      } else if (String(d.id).startsWith('vfx:')) toast('Drop video effects onto a clip', 'They follow the person in that clip.');
      else addEffectLayer(d.id, { trackId: track.id, start: t });
      return;
    }
    const start = h?.mode === 'ghost' && h.trackId === track.id ? h.t : t;
    if (d.type === 'media') {
      const m = getProject().media.find((x) => x.id === d.id);
      if (m && !trackAccepts(track, m.type)) toast(`${m.type === 'audio' ? 'Audio' : 'Visual'} clips go on ${m.type === 'audio' ? 'audio' : 'video'} tracks`, 'Placed on the nearest matching track.');
      addMedia(d.id, { trackId: m && trackAccepts(track, m.type) ? track.id : undefined, start });
    } else if (d.type === 'title') {
      // Free spot here → placed here; otherwise into a Titles track (created automatically if needed).
      addTitle(d.id, { trackId: track.id, start: t });
    } else if (d.type === 'background') {
      const b = BACKGROUNDS.find((x) => x.id === d.id);
      addGenerated({ ...b.gen }, { name: b.name, trackId: track.kind === 'video' ? track.id : undefined, start });
    }
  };

  /** Dropped above / below the tracks: create a track of the right kind there, then drop onto it. */
  const onZoneDrop = (e, where) => {
    const raw = e.dataTransfer.getData(DRAG_TYPE);
    const files = [...e.dataTransfer.files];
    if (!raw && !files.length) return;
    e.preventDefault();
    let kind = 'video';
    if (files.length) kind = files.every((f) => f.type.startsWith('audio')) ? 'audio' : 'video';
    else {
      const d = JSON.parse(raw);
      if (d.type === 'media') kind = getProject().media.find((m) => m.id === d.id)?.type === 'audio' ? 'audio' : 'video';
    }
    const id = insertTrack(kind, where);
    const track = id && getProject().tracks.find((x) => x.id === id);
    if (track) onLaneDrop(e, track);
  };
  const [addMenu, setAddMenu] = useState(false);
  const [trackMenu, setTrackMenu] = useState(null);
  const clipMenu = useUI((u) => u.clipMenu);
  const closeClipMenu = useCallback(() => setUI({ clipMenu: null }), []);
  const loop = useUI((u) => !!u.loop);
  const toggleLoop = () => {
    engine.loop = !loop;
    setUI({ loop: !loop });
  };
  // Zoom is logarithmic (0.2…400 px/s) so a one-hour edit and a single frame both fit.
  const tool = useUI((u) => u.tool || 'select');
  const [bladeX, setBladeX] = useState(null);
  /** Lane point → { time, lane, clip, track } (null when not over a track lane). */
  const laneHit = (e) => {
    const lane = e.target.closest?.('.tl-lane');
    if (!lane) return null;
    const t = Math.max(0, (e.clientX - lane.getBoundingClientRect().left) / zoom);
    const clipEl = e.target.closest('[data-clip]');
    const p0 = getProject();
    return { t, lane, track: p0.tracks.find((x) => x.id === lane.dataset.track), clip: clipEl && p0.clips.find((c) => c.id === clipEl.dataset.clip) };
  };
  const onToolMove = (e) => {
    if (tool !== 'blade') return;
    const h = laneHit(e);
    setBladeX(h?.clip ? h.t : null);
  };
  // Non-select tools take over clicks on the track lanes (ruler, headers and controls keep working).
  const onToolDown = (e) => {
    if (tool === 'select' || e.button !== 0 || e.target.closest('button, input, .tl-tx')) return;
    const h = laneHit(e);
    if (!h) return;
    e.stopPropagation();
    e.preventDefault();
    if (tool === 'blade') {
      if (!h.clip || h.track?.locked) return;
      const id = splitAt(h.clip.id, h.t);
      if (id) toast('Clip cut', `Split at ${formatShort(h.t)} with the Blade tool. Press V for the Select tool.`);
      else toast('Too close to the edge', 'Cut a little further inside the clip.');
    } else if (tool === 'hand') {
      const sc = scroller.current;
      const sx = e.clientX;
      const sy = e.clientY;
      const l0 = sc.scrollLeft;
      const t0 = sc.scrollTop;
      sc.classList.add('is-panning');
      const mv = (ev) => {
        sc.scrollLeft = l0 - (ev.clientX - sx);
        sc.scrollTop = t0 - (ev.clientY - sy);
      };
      const up = () => {
        sc.classList.remove('is-panning');
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
    } else if (tool === 'zoom') {
      const sc = scroller.current;
      const nz = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, e.altKey ? zoom / 1.6 : zoom * 1.6));
      const px = HEAD_W + h.t * zoom - sc.scrollLeft; // keep the clicked time under the cursor
      setUI({ zoom: nz });
      requestAnimationFrame(() => (sc.scrollLeft = Math.max(0, HEAD_W + h.t * nz - px)));
    } else if (tool === 'trackfwd') {
      const ids = getProject()
        .clips.filter((c) => !c.parentId && clipEnd(c) > h.t + 1e-6 && (!e.shiftKey || c.trackId === h.track?.id))
        .map((c) => c.id);
      setUI({ multiSel: ids, selectedId: null });
      toast(`${ids.length} clip${ids.length === 1 ? '' : 's'} selected forward`, e.shiftKey ? 'On this track, from this point on.' : 'On every track, from this point on. Drag one to move them all.');
    }
  };

  const setZoom = (z) => {
    const nz = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
    setUI({ zoom: nz });
    // keep the playhead where it was on screen
    const sc = scroller.current;
    if (sc) {
      const px = timeStore.get().t * zoom - sc.scrollLeft;
      requestAnimationFrame(() => (sc.scrollLeft = Math.max(0, timeStore.get().t * nz - px)));
    }
  };
  const fit = () => {
    setUI({ zoom: Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, (vw - HEAD_W - 40) / Math.max(1, total))) });
    if (scroller.current) scroller.current.scrollLeft = 0;
  };

  const selClip = useProject((p) => p.clips.find((c) => c.id === selectedId));
  const selectedVisual = !!selClip && ['video', 'image', 'generated', 'color'].includes(selClip.kind);
  const speedable = !!selClip && ['video', 'audio', 'generated'].includes(selClip.kind);
  const addMarker = () => {
    if (!requireFeature('enhancedTimeline', 'Timeline markers')) return;
    const t = timeStore.get().t;
    update((d) => void d.markers.push({ id: `m${Date.now()}`, t, name: `Marker ${d.markers.length + 1}`, color: ['#ff5a4f', '#4f8bff'][d.markers.length % 2] }));
  };

  // Resize the timeline by dragging its top edge
  const startResize = (e) => {
    const sy = e.clientY;
    // .timeline is display:contents in the grid layout: measure the tracks area (+ its toolbar row).
    const h0 = scroller.current.getBoundingClientRect().height;
    const move = (ev) => setUI({ tlHeight: Math.max(160, Math.min(window.innerHeight - 240, h0 - (ev.clientY - sy))) });
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('is-resizing');
      window.dispatchEvent(new Event('resize')); // the preview re-fits its canvas
    };
    document.body.classList.add('is-resizing');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // While media / library items are dragged, open up the new-track drop zones.
  useEffect(() => {
    let tm = 0;
    const on = (e) => {
      if (!e.dataTransfer?.types.includes(DRAG_TYPE) && !e.dataTransfer?.types.includes('Files')) return;
      clearTimeout(tm);
      document.body.classList.add('is-dragging-media');
      tm = setTimeout(() => document.body.classList.remove('is-dragging-media'), 400); // cleared on every dragover
    };
    const off = () => {
      clearTimeout(tm);
      document.body.classList.remove('is-dragging-media');
    };
    window.addEventListener('dragover', on);
    window.addEventListener('drop', off);
    window.addEventListener('dragend', off);
    return () => {
      window.removeEventListener('dragover', on);
      window.removeEventListener('drop', off);
      window.removeEventListener('dragend', off);
    };
  }, []);

  useEffect(() => {
    // Never let a saved height hide the timeline or squeeze the preview out on a smaller window.
    if (tlHeight) document.querySelector('.ed-app')?.style.setProperty('--tl-h', `clamp(160px, ${tlHeight}px, max(160px, calc(100vh - 240px)))`);
  }, [tlHeight]);

  // Everything the timeline can do — listed in the grid-button menu (same handlers as the toolbar buttons).
  const toolActions = [
    { label: 'Undo', key: 'Ctrl+Z', onClick: undo, icon: <><path d="m9 20-5-5 5-5" /><path d="M4 15h10.5a5.5 5.5 0 0 0 0-11H11" /></> },
    { label: 'Redo', key: 'Ctrl+Shift+Z', onClick: redo, icon: <><path d="m15 20 5-5-5-5" /><path d="M20 15H9.5a5.5 5.5 0 0 1 0-11H13" /></> },
    '-',
    { label: 'Split at playhead', key: 'S', onClick: splitAtPlayhead, icon: <><circle cx="18" cy="6" r="3" /><circle cx="18" cy="18" r="3" /><path d="M15.88 8.12 12 12M4 4l11.88 11.88M9.2 14.8 4 20" /></> },
    { label: 'Delete', key: 'Del', disabled: !selectedId && !multiSel?.length, onClick: () => (multiSel?.length ? deleteSelection() : deleteClip()), icon: <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6" /> },
    { label: 'Duplicate', key: 'Ctrl+D', disabled: !selectedId, onClick: () => duplicateClip(), icon: <><rect x="8" y="8" width="13" height="13" rx="2.5" /><path d="M16 8V5.5A2.5 2.5 0 0 0 13.5 3h-8A2.5 2.5 0 0 0 3 5.5v8A2.5 2.5 0 0 0 5.5 16H8" /></> },
    { label: 'Crop', disabled: !selectedVisual, why: 'Select a video or image clip', onClick: () => (setClip(selectedId, (c) => void (c.off = { ...(c.off || {}), crop: false })), openInspectorSection('video', 'Crop')), icon: <><path d="M6 2v14a2 2 0 0 0 2 2h14" /><path d="M18 22V8a2 2 0 0 0-2-2H2" /></> },
    { label: 'Speed', disabled: !speedable, why: 'Select a video or audio clip', onClick: () => setUI({ inspTab: 'speed' }), icon: <><path d="M10 2h4M12 14l3-3" /><circle cx="12" cy="14" r="8" /></> },
    { label: 'Mask', disabled: !selectedVisual, why: 'Select a video or image clip', onClick: () => (addMask(selectedId, 'rect'), openInspectorSection('video', 'MASK')), icon: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="12" cy="12" r="4.5" /></> },
    { label: 'Colour', disabled: !selectedVisual, why: 'Select a video or image clip', onClick: () => setUI({ inspTab: 'color' }), icon: <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.83-.44-1.12-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.01 17.46 2 12 2z" /> },
    '-',
    { label: 'Add title at playhead', onClick: () => addTitle('default'), icon: <path d="M4 7V4h16v3M9 20h6M12 4v16" /> },
    { label: 'Add marker', key: 'M', onClick: addMarker, icon: <path d="M6 21V4h12l-3 4.5L18 13H6" /> },
    { label: 'Add video track', onClick: () => insertTrack('video', 'top'), icon: <><rect x="2.5" y="5" width="15" height="14" rx="2" /><path d="M17.5 10l4-2.5v9l-4-2.5M10 9v6M7 12h6" /></> },
    { label: 'Add audio track', onClick: () => insertTrack('audio', 'bottom'), icon: <><path d="M9 18V5l10-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="16" cy="16" r="3" /></> },
    '-',
    { label: 'Zoom in', key: '+', onClick: () => setZoom(zoom * 1.4), icon: <><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3M11 8v6M8 11h6" /></> },
    { label: 'Zoom out', key: '−', onClick: () => setZoom(zoom / 1.4), icon: <><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3M8 11h6" /></> },
    { label: 'Fit timeline to window', onClick: fit, icon: <path d="M3 9V4h5M21 9V4h-5M3 15v5h5M21 15v5h-5" /> },
  ];

  return (
    <section className="timeline" data-snap={snapping ? '1' : '0'}>
      <div className="tl-resizer" onPointerDown={startResize} title="Drag to resize the timeline" />
      <div className="tl-bar tlr-bar">
        <div className="tlr-tools">
          <ToolPicker snapping={snapping} actions={toolActions} />
          <span className="tlr-sep" />
          <TB title="Undo (Ctrl+Z)" onClick={undo}>
            <path d="m9 20-5-5 5-5" />
            <path d="M4 15h10.5a5.5 5.5 0 0 0 0-11H11" />
          </TB>
          <TB title="Redo (Ctrl+Shift+Z)" onClick={redo}>
            <path d="m15 20 5-5-5-5" />
            <path d="M20 15H9.5a5.5 5.5 0 0 1 0-11H13" />
          </TB>
          <span className="tlr-sep" />
          <TB title="Delete (Del)" disabled={!selectedId && !multiSel?.length} onClick={() => (multiSel?.length ? deleteSelection() : deleteClip())}>
            <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6" />
          </TB>
          <TB title="Split at playhead (S)" onClick={splitAtPlayhead}>
            <circle cx="18" cy="6" r="3" />
            <circle cx="18" cy="18" r="3" />
            <path d="M15.88 8.12 12 12M4 4l11.88 11.88M9.2 14.8 4 20" />
          </TB>
          <TB title="Crop" disabled={!selectedVisual} onClick={() => {
            setClip(selectedId, (c) => void (c.off = { ...(c.off || {}), crop: false }));
            openInspectorSection('video', 'Crop');
          }}>
            <path d="M6 2v14a2 2 0 0 0 2 2h14" />
            <path d="M18 22V8a2 2 0 0 0-2-2H2" />
          </TB>
          <TB title="Duplicate (Ctrl+D)" disabled={!selectedId} onClick={() => duplicateClip()}>
            <rect x="8" y="8" width="13" height="13" rx="2.5" />
            <path d="M16 8V5.5A2.5 2.5 0 0 0 13.5 3h-8A2.5 2.5 0 0 0 3 5.5v8A2.5 2.5 0 0 0 5.5 16H8" />
          </TB>
          <TB title="Speed" disabled={!speedable} onClick={() => setUI({ inspTab: 'speed' })}>
            <path d="M10 2h4M12 14l3-3" />
            <circle cx="12" cy="14" r="8" />
          </TB>
          <TB
            title="Mask"
            disabled={!selectedVisual}
            onClick={() => {
              addMask(selectedId, 'rect');
              openInspectorSection('video', 'MASK');
            }}
          >
            <rect x="3" y="3" width="18" height="18" rx="3" />
            <circle cx="12" cy="12" r="4.5" />
          </TB>
          <TB title="Colour" disabled={!selectedVisual} onClick={() => setUI({ inspTab: 'color' })}>
            <circle cx="13.5" cy="6.5" r=".6" fill="currentColor" />
            <circle cx="17.5" cy="10.5" r=".6" fill="currentColor" />
            <circle cx="8.5" cy="7.5" r=".6" fill="currentColor" />
            <circle cx="6.5" cy="12.5" r=".6" fill="currentColor" />
            <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.83-.44-1.12-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.01 17.46 2 12 2z" />
          </TB>
          <TB title="Add title at the playhead" onClick={() => addTitle('default')}>
            <path d="M4 7V4h16v3M9 20h6M12 4v16" />
          </TB>
          <TB title="Add marker (M)" onClick={addMarker}>
            <path d="M6 21V4h12l-3 4.5L18 13H6" />
          </TB>
          <span className="tlr-sep" />
          <button className="tlr-addtrack" onClick={() => insertTrack('video', 'top')} title="Add a video track on top">
            + Video Track
          </button>
          <button className="tlr-addtrack" onClick={() => insertTrack('audio', 'bottom')} title="Add an audio track at the bottom">
            + Audio Track
          </button>
        </div>
        <div className="tlr-zoom">
          <button onClick={() => setZoom(zoom / 1.4)} title="Zoom out (−)" aria-label="Zoom out">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
              <circle cx="8" cy="8" r="6" />
              <path d="M5.5 8h5" />
            </svg>
          </button>
          <input type="range" min="0" max="1000" step="1" value={zoomToSlider(zoom)} style={{ '--pct': `${zoomToSlider(zoom) / 10}%` }} onChange={(e) => setZoom(sliderToZoom(+e.target.value))} onDoubleClick={fit} title="Zoom (double-click to fit the whole edit)" aria-label="Timeline zoom" />
          <button onClick={() => setZoom(zoom * 1.4)} title="Zoom in (+)" aria-label="Zoom in">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
              <circle cx="8" cy="8" r="6" />
              <path d="M8 5.5v5M5.5 8h5" />
            </svg>
          </button>
        </div>
      </div>

      {/* One scroll container: ruler sticks to the top, track headers stick to the left. */}
      <div
        className={`tl-scroll tool-${tool}`}
        ref={scroller}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setHover(null)}
        onPointerDownCapture={onToolDown}
        onPointerMove={onToolMove}
        onPointerLeave={() => setBladeX(null)}
      >
        <div className="tl-canvas" style={{ width: HEAD_W + width }}>
          {tool === 'blade' && bladeX != null && <div className="tl-blade-line" style={{ left: HEAD_W + bladeX * zoom }} />}
          <div className="tl-row tl-row--ruler">
            <div className="tl-corner">
              <CornerTime />
            </div>
            <Ruler zoom={zoom} width={width} markers={p.markers} onMarkerMenu={(id, x, y) => setMarkerMenu({ id, x, y })} />
          </div>

          <TrackDropZone where="top" width={width} onDrop={onZoneDrop} />
          {p.tracks.map((t) => {
            const js = t.kind === 'video' ? junctions(p.clips, t.id) : [];
            const joined = new Set(js.filter((j) => j.b.transitionIn).map((j) => j.b.id));
            const hv = hover && hover.trackId === t.id ? hover : null;
            return [
              // Preview of the new video layer a drop here would create (directly above this track).
              hv?.mode === 'newtrack' && (
                <div key={`${t.id}-new`} className="tl-row tl-row--newtrack" style={{ height: TRACK_H.video }}>
                  <div className="tl-head tl-head--video tl-head--new">
                    <span className="tl-head__badge">{hv.layerName}</span>
                    <span className="tl-head__name">New video layer</span>
                  </div>
                  <div className="tl-lane tl-lane--video is-target" style={{ width }} onDragOver={(e) => onLaneDragOver(e, t)} onDrop={(e) => onLaneDrop(e, t)}>
                    <div className={`tl-ghost ${hv.kind === 'effect' ? 'tl-ghost--effect' : 'tl-ghost--title'}`} style={{ left: hv.t * zoom, width: Math.max(10, hv.dur * zoom) }}>
                      <span>{hv.label}</span>
                    </div>
                  </div>
                </div>
              ),
              <div key={t.id} className="tl-row" style={{ height: rowH(p, t) }}>
                <div className={`tl-head tl-head--${t.kind} tlr-head`} onContextMenu={(e) => {
                  e.preventDefault();
                  setTrackMenu({ id: t.id, x: e.clientX, y: e.clientY });
                }}>
                  <TrackName track={t} />
                  <button className={`tlr-hbtn ${t.locked ? 'is-on' : ''}`} onClick={() => setTrack(t.id, { locked: !t.locked })} title={t.locked ? 'Unlock track' : 'Lock track'} aria-label="Lock track">
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round">
                      <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
                      <path d={t.locked ? 'M5.5 7V5a2.5 2.5 0 0 1 5 0v2' : 'M5.5 7V5a2.5 2.5 0 0 1 4.9-.7'} />
                    </svg>
                  </button>
                  <button className={`tlr-hbtn ${t.hidden ? 'is-on' : ''}`} onClick={() => setTrack(t.id, { hidden: !t.hidden })} title={t.hidden ? 'Show track' : 'Hide track'} aria-label="Show / hide track" disabled={t.kind === 'audio'}>
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round">
                      <path d="M1.8 8S4 3.8 8 3.8 14.2 8 14.2 8 12 12.2 8 12.2 1.8 8 1.8 8z" />
                      <circle cx="8" cy="8" r="1.9" />
                      {t.hidden && <path d="M3 13 13 3" />}
                    </svg>
                  </button>
                  {/* Speaker on video and audio tracks (text has no sound). On video tracks it mutes / unmutes the clips' own embedded audio (nothing is detached). */}
                  {t.kind !== 'text' && (
                  <button
                    className={`tlr-hbtn tlr-hbtn--mute ${t.muted ? 'is-on is-muted' : ''}`}
                    onClick={() => {
                      setTrack(t.id, { muted: !t.muted });
                      toast(t.muted ? `${t.name} audio on` : `${t.name} muted`, t.kind === 'video' ? (t.muted ? 'The original sound of the videos on this track plays again.' : 'The videos keep playing silently — their audio is not detached.') : t.muted ? 'This audio track plays again.' : 'This audio track is silent in preview and export.');
                    }}
                    title={t.muted ? `Unmute ${t.kind === 'video' ? 'the videos’ original audio on this track' : 'track'}` : `Mute ${t.kind === 'video' ? 'the videos’ original audio on this track' : 'track'}`}
                    aria-label={t.muted ? 'Unmute track audio' : 'Mute track audio'}
                    aria-pressed={!!t.muted}
                  >
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round">
                      <path d="M2.5 6.2h2.3L8 3.5v9L4.8 9.8H2.5z" />
                      {t.muted ? <path d="M10.5 6.2l3.3 3.6M13.8 6.2l-3.3 3.6" /> : <path d="M10.5 5.8a3 3 0 0 1 0 4.4" />}
                    </svg>
                  </button>
                  )}
                </div>
                <div
                  data-track={t.id}
                  className={`tl-lane tl-lane--${t.kind} ${t.locked ? 'is-locked' : ''} ${t.hidden ? 'is-hidden' : ''} ${hv?.mode === 'invalid' ? 'is-invalid' : ''} ${hv && hv.mode !== 'invalid' ? 'is-target' : ''}`}
                  style={{ width }}
                  onPointerDown={(e) => e.target === e.currentTarget && select(null)}
                  onDragOver={(e) => onLaneDragOver(e, t)}
                  onDrop={(e) => onLaneDrop(e, t)}
                >
                  {p.clips
                    .filter((c) => c.trackId === t.id && !c.parentId)
                    .map((c) => (
                      <ClipView
                        key={c.id}
                        clip={c}
                        track={t}
                        zoom={zoom}
                        media={p.media.find((m) => m.id === c.mediaId)}
                        selected={c.id === selectedId || multiSel?.includes(c.id)}
                        selectedId={selectedId}
                        joinedIn={joined.has(c.id)}
                      />
                    ))}
                  {js
                    .filter((j) => j.b.transitionIn)
                    .map((j) => (
                      <JunctionChip key={j.b.id} j={j} zoom={zoom} selected={selectedId === j.b.id} />
                    ))}
                  {hover && t.kind === 'video' && hover.mode !== 'junction' && dragInfo(dragState.current)?.kind === 'transition' &&
                    js.map((j) => <span key={`jh${j.b.id}`} className="tl-junction-hint" style={{ left: j.t * zoom }} />)}
                  {hv?.mode === 'ghost' && (
                    <div className={`tl-ghost ${hv.kind === 'effect' ? 'tl-ghost--effect' : hv.kind === 'text' ? 'tl-ghost--title' : ''}`} style={{ left: hv.t * zoom, width: Math.max(8, hv.dur * zoom) }}>
                      <span>{hv.label}</span>
                    </div>
                  )}
                  {hv?.mode === 'line' && <div className="tl-dropline" style={{ left: hv.t * zoom }} />}
                  {hv?.mode === 'junction' && (
                    <div className="tl-junction tl-junction--preview" style={{ left: hv.t * zoom - Math.max(24, hv.dur * zoom) / 2, width: Math.max(24, hv.dur * zoom) }}>
                      <span className="tl-junction__icon">{transitionById(dragState.current?.id)?.icon}</span>
                    </div>
                  )}
                  {hv?.mode === 'clip' && <ClipTarget clipId={hv.clipId} edge={hv.edge} zoom={zoom} />}
                  {hv?.mode === 'newtrack' && hv.clipId && <ClipTarget clipId={hv.clipId} zoom={zoom} />}
                </div>
              </div>,
            ];
          })}

          <TrackDropZone where="bottom" width={width} onDrop={onZoneDrop} />
          {p.clips.length === 0 && <div className="tl-empty">Drag media, titles, audio or backgrounds onto a track</div>}
          <PlayheadLine zoom={zoom} />
        </div>
      </div>
      {markerMenu && <MarkerMenu key={markerMenu.id} menu={markerMenu} onClose={closeMarkerMenu} />}
      {trackMenu && <TrackMenu menu={trackMenu} onClose={() => setTrackMenu(null)} />}
      {clipMenu && <ClipMenu key={clipMenu.id} menu={clipMenu} onClose={closeClipMenu} />}
    </section>
  );
}

/** Track name: double-click to rename (Enter saves, Esc cancels, empty = automatic name). */
function TrackName({ track }) {
  const [edit, setEdit] = useState(null);
  const renaming = useUI((u) => u.renamingTrack === track.id);
  useEffect(() => {
    if (renaming) {
      setEdit(track.name);
      setUI({ renamingTrack: null });
    }
  }, [renaming, track.name]);
  if (edit !== null)
    return (
      <input
        className="tlr-name tlr-name--edit"
        autoFocus
        value={edit}
        onChange={(e) => setEdit(e.target.value)}
        onBlur={() => {
          renameTrack(track.id, edit);
          setEdit(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') setEdit(null);
          e.stopPropagation();
        }}
        aria-label="Track name"
      />
    );
  return (
    <span className="tlr-name" title={`${track.name} — double-click to rename, right-click for more`} onDoubleClick={() => setEdit(track.name)}>
      {track.name}
    </span>
  );
}

const MI = {
  rename: <path d="M10.5 3.2 12.8 5.5 6 12.3H3.7V10zM3 14h10" />,
  lock: (
    <>
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </>
  ),
  unlock: (
    <>
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 0 1 4.9-.7" />
    </>
  ),
  mute: <path d="M2.5 6.2h2.3L8 3.5v9L4.8 9.8H2.5zM10.5 6.2l3.3 3.6M13.8 6.2l-3.3 3.6" />,
  unmute: <path d="M2.5 6.2h2.3L8 3.5v9L4.8 9.8H2.5zM10.5 5.8a3 3 0 0 1 0 4.4M12.2 4.2a5.4 5.4 0 0 1 0 7.6" />,
  del: <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5a1 1 0 0 0 1 .9h3.6a1 1 0 0 0 1-.9l.7-8.5M7 7v4.5M9 7v4.5" />,
  detach: <path d="M2 8h1.2M4.6 5.5v5M7 3.5v9M9.4 6v4M11.8 7v2M14 8h-.6M1.5 13.5l13-11" />,
  go: <path d="M4.5 2.5h7v11L8 10.8l-3.5 2.7z" />,
  copy: (
    <>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
      <path d="M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" />
    </>
  ),
  paste: (
    <>
      <rect x="3" y="3.5" width="10" height="10.5" rx="1.5" />
      <path d="M6 3.5V2.6c0-.3.3-.6.6-.6h2.8c.3 0 .6.3.6.6v.9M5.8 8h4.4M5.8 10.6h3" />
    </>
  ),
  close: <path d="M4 4l8 8M12 4l-8 8" />,
};

/** Close a floating menu on outside click / Escape and keep it inside the window. */
function useFloatingMenu(ref, menu, onClose) {
  const [pos, setPos] = useState({ left: menu.x, top: menu.y });
  useEffect(() => {
    const out = (e) => !ref.current?.contains(e.target) && onClose();
    const key = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', out, true);
    window.addEventListener('keydown', key);
    const r = ref.current?.getBoundingClientRect();
    if (r) setPos({ left: Math.max(8, Math.min(menu.x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(menu.y, window.innerHeight - r.height - 8)) });
    return () => {
      window.removeEventListener('pointerdown', out, true);
      window.removeEventListener('keydown', key);
    };
  }, [ref, onClose, menu.x, menu.y]);
  return pos;
}

function MenuItem({ icon, label, onClick, danger, disabled, hint, kbd }) {
  return (
    <button type="button" role="menuitem" className={`tkm__item ${danger ? 'is-danger' : ''}`} onClick={onClick} disabled={disabled} title={hint}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {icon}
      </svg>
      <span>{label}</span>
      {kbd && <kbd className="tkm__kbd">{kbd}</kbd>}
    </button>
  );
}

/** Clip right-click menu: Copy · Paste · (Detach Audio) · Delete Clip. */
function ClipMenu({ menu, onClose }) {
  const clip = useProject((p) => p.clips.find((c) => c.id === menu.id));
  const media = useProject((p) => p.media.find((m) => m.id === clip?.mediaId));
  const ref = useRef(null);
  const pos = useFloatingMenu(ref, menu, onClose);
  const shown = (clip?.name || clip?.kind || '').replace(/\.[a-z0-9]{2,4}$/i, '');
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(shown);
  if (!clip) return null;
  // Only a video that really carries sound (and still has it attached) offers Detach Audio.
  const canDetach = clip.kind === 'video' && media?.hasAudio === true && !clip.audioDetached;
  const go = (fn) => {
    fn();
    onClose();
  };
  return (
    <div ref={ref} className="tkm" style={pos} role="menu" aria-label="Clip options" onContextMenu={(e) => e.preventDefault()}>
      <div className="tkm__head">{shown}</div>
      {renaming ? (
        <form
          className="tkm__rename"
          onSubmit={(e) => {
            e.preventDefault();
            const v = name.trim();
            if (v && v !== shown) {
              setClip(clip.id, (c) => void (c.name = v));
              toast('Clip renamed', `“${shown}” is now “${v}”.`);
            }
            onClose();
          }}
        >
          <input autoFocus value={name} maxLength={120} placeholder="Clip name" onFocus={(e) => e.target.select()} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => (e.stopPropagation(), e.key === 'Escape' && onClose())} aria-label="Clip name" />
          <button type="submit">Save</button>
        </form>
      ) : (
        <MenuItem icon={MI.rename} label="Rename" onClick={() => setRenaming(true)} />
      )}
      <MenuItem icon={MI.copy} label="Copy" kbd="Ctrl+C" onClick={() => go(() => copyClip(clip.id))} />
      <MenuItem icon={MI.paste} label="Paste" kbd="Ctrl+V" disabled={!hasClipboard()} hint={hasClipboard() ? 'Paste at the playhead' : 'Copy a clip first'} onClick={() => go(() => pasteClip())} />
      {canDetach && <MenuItem icon={MI.detach} label="Detach Audio" onClick={() => go(() => detachAudio(clip.id))} />}
      <div className="tkm__sep" />
      <MenuItem icon={MI.del} label="Delete Clip" kbd="Del" danger onClick={() => go(() => deleteClip(clip.id))} />
    </div>
  );
}

/** Track right-click menu: Rename · Lock/Unlock · Mute/Unmute · Delete. */
function TrackMenu({ menu, onClose }) {
  const t = getProject().tracks.find((x) => x.id === menu.id);
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: menu.x, top: menu.y });
  useEffect(() => {
    const out = (e) => !ref.current?.contains(e.target) && onClose();
    const key = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', out);
    window.addEventListener('keydown', key);
    // keep the menu on screen
    const r = ref.current?.getBoundingClientRect();
    if (r) setPos({ left: Math.min(menu.x, window.innerWidth - r.width - 8), top: Math.min(menu.y, window.innerHeight - r.height - 8) });
    return () => {
      window.removeEventListener('pointerdown', out);
      window.removeEventListener('keydown', key);
    };
  }, [onClose, menu.x, menu.y]);
  if (!t) return null;
  const go = (fn) => {
    fn();
    onClose();
  };
  const Item = ({ icon, label, onClick, danger, disabled, hint }) => (
    <button type="button" role="menuitem" className={`tkm__item ${danger ? 'is-danger' : ''}`} onClick={onClick} disabled={disabled} title={hint}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {icon}
      </svg>
      <span>{label}</span>
    </button>
  );
  return (
    <div ref={ref} className="tkm" style={pos} role="menu" aria-label={`${t.name} options`}>
      <div className="tkm__head">{t.name}</div>
      <Item icon={MI.rename} label="Rename" onClick={() => go(() => setUI({ renamingTrack: t.id }))} />
      <Item icon={t.locked ? MI.unlock : MI.lock} label={t.locked ? 'Unlock' : 'Lock'} onClick={() => go(() => setTrack(t.id, { locked: !t.locked }))} />
      <Item icon={t.muted ? MI.unmute : MI.mute} label={t.muted ? 'Unmute' : 'Mute'} onClick={() => go(() => setTrack(t.id, { muted: !t.muted }))} />
      <div className="tkm__sep" />
      <Item icon={MI.del} label="Delete track" danger disabled={t.base} hint={t.base ? `${t.name} is permanent` : undefined} onClick={() => go(() => deleteTrack(t.id))} />
    </div>
  );
}

/** Thin strip above / below the tracks: dropping here creates a new track (video above, audio below). */
function TrackDropZone({ where, width, onDrop }) {
  const [over, setOver] = useState(false);
  return (
    <div className={`tl-row tl-dropzone tl-dropzone--${where} ${over ? 'is-over' : ''}`}>
      <div className="tl-head tl-dropzone__head" />
      <div
        className="tl-dropzone__lane"
        style={{ width }}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(DRAG_TYPE) && !e.dataTransfer.types.includes('Files')) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          if (!over) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          setOver(false);
          onDrop(e, where);
        }}
      >
        {over && <span>{where === 'top' ? 'Drop to add a new video track here' : 'Drop to add a new track here'}</span>}
      </div>
    </div>
  );
}

function ClipTarget({ clipId, edge, zoom }) {
  const c = getProject().clips.find((x) => x.id === clipId);
  if (!c) return null;
  const w = clipDuration(c) * zoom;
  return <div className={`tl-cliptarget ${edge ? `tl-cliptarget--${edge}` : ''}`} style={{ left: c.start * zoom, width: w }} />;
}

let zoomForJump = 60;
function TimeJump() {
  const t = useTime();
  zoomForJump = useUI((u) => u.zoom);
  const [edit, setEdit] = useState(null);
  const precise = canUse(tier(), 'precision');
  if (edit !== null) {
    return (
      <input
        className="tc-input"
        autoFocus
        value={edit}
        onChange={(e) => setEdit(e.target.value)}
        onBlur={() => setEdit(null)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            const parts = edit.split(':').map(Number);
            const [h, m, s, f] = [0, 0, 0, 0].map((_, i) => parts[parts.length - 4 + i] || 0);
            engine.seek(h * 3600 + m * 60 + s + f / FPS);
            setEdit(null);
          }
          if (e.key === 'Escape') setEdit(null);
        }}
      />
    );
  }
  return (
    <button className="tc-big" onClick={() => (precise ? setEdit(formatTC(t)) : requireFeature('precision', 'Timecode entry'))} title={precise ? 'Click to type a timecode' : 'Timecode entry is a FLARE EDIT PRO precision tool'}>
      {formatTC(t)}
    </button>
  );
}
