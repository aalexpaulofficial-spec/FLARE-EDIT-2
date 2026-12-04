/*
 * Preview overlay for the AI tools (ui.aiTool):
 *   erase  — Magic Box / Smart Brush / Eraser selection for the AI Object Remover (red = will be removed)
 *   pick   — Chroma Key eyedropper (samples the clip's own source pixels, not the keyed result)
 *   faces  — AI Face Mosaic face selection (click a face to include / exclude it)
 * Pointer positions are mapped back into the clip's source picture through engine.srcMap.
 */
import { useEffect, useRef, useState } from 'react';
import { useUI, useProject, setUI, getProject, checkpoint, clipEnd, toast } from '../store.js';
import { useTime } from '../timeStore.js';
import { setAiTool } from '../actions.js';
import { engine } from '../engine/engine.js';
import { drawEraseMask } from '../engine/srcfx.js';
import { lastFaces } from '../ai/runtime.js';

const SH = 1000; // source space used for drawing (height); width = aspect × SH

function mapping(clip, rect) {
  const m = engine.srcMap.get(clip.id);
  if (!m || !rect) return null;
  const SW = m.ar * SH;
  // source pixels → stage pixels
  const M = new DOMMatrix()
    .translate(rect.left, rect.top)
    .scale(rect.scale)
    .multiply(m.m)
    .translate(m.dx, m.dy)
    .scale(m.dw / ((m.u1 - m.u0) * SW), m.dh / ((m.v1 - m.v0) * SH))
    .translate(-m.u0 * SW, -m.v0 * SH);
  const inv = M.inverse();
  return {
    SW,
    M,
    toUV: (x, y) => {
      const p = new DOMPoint(x, y).matrixTransform(inv);
      return [p.x / SW, p.y / SH];
    },
    toStage: (u, v) => {
      const p = new DOMPoint(u * SW, v * SH).matrixTransform(M);
      return [p.x, p.y];
    },
    unit: Math.hypot(M.a, M.b), // stage px per source px
  };
}

/** Average colour of the clip's source around (u, v). */
function sampleSource(clip, u, v) {
  const src = clip.kind === 'image' ? engine.images.get(clip.mediaId) : engine.els.get(clip.id);
  const w = src?.videoWidth || src?.naturalWidth;
  const h = src?.videoHeight || src?.naturalHeight;
  if (!w || !h) return null;
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d', { willReadFrequently: true });
  const r = Math.max(2, Math.round(Math.min(w, h) * 0.004));
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, Math.max(0, u * w - r), Math.max(0, v * h - r), r * 2, r * 2, 0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data;
  return `#${[d[0], d[1], d[2]].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}

export default function AiToolOverlay({ getRect }) {
  const tool = useUI((u) => u.aiTool);
  const brush = useUI((u) => u.aiBrush ?? 0.06);
  const clip = useProject((p) => p.clips.find((c) => c.id === tool?.clipId));
  const t = useTime();
  const ref = useRef(null);
  const [hover, setHover] = useState(null);
  const [box, setBox] = useState(null);
  const [, force] = useState(0);
  const inClip = clip && t >= clip.start && t < clipEnd(clip);

  // Esc leaves the tool; the selected clip changing ends it too.
  useEffect(() => {
    if (!tool) return undefined;
    const key = (e) => e.key === 'Escape' && setUI({ aiTool: null });
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [tool]);
  useEffect(() => {
    if (tool && !clip) setUI({ aiTool: null });
  }, [tool, clip]);
  // Redraw after the engine has drawn (srcMap / faces update with the frame).
  useEffect(() => {
    if (!tool) return undefined;
    const id = setInterval(() => force((x) => x + 1), tool.kind === 'faces' ? 120 : 400);
    return () => clearInterval(id);
  }, [tool]);

  const rect = tool && clip ? getRect() : null;
  const map = inClip && rect ? mapping(clip, rect) : null;

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    const W = c.clientWidth;
    const H = c.clientHeight;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    if (!map || !tool) return;
    if (tool.kind === 'erase') {
      const off = document.createElement('canvas');
      off.width = c.width;
      off.height = c.height;
      const og = off.getContext('2d');
      const M = new DOMMatrix().scale(dpr).multiply(map.M);
      og.setTransform(M);
      drawEraseMask(og, clip.erase?.strokes || [], map.SW, SH, '#ff2d55');
      if (box) drawEraseMask(og, [{ t: 'box', r: box }], map.SW, SH, '#ff2d55');
      g.globalAlpha = clip.erase?.applied ? 0.18 : 0.48;
      g.drawImage(off, 0, 0);
      g.globalAlpha = 1;
      if (box) {
        const [x0, y0] = map.toStage(box[0], box[1]);
        const [x1, y1] = map.toStage(box[0] + box[2], box[1] + box[3]);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.strokeStyle = '#fff';
        g.setLineDash([5, 4]);
        g.lineWidth = 1.5;
        g.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
        g.setLineDash([]);
      }
      if (hover && tool.tool !== 'box') {
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const r = (brush * Math.min(map.SW, SH) * map.unit) / 2;
        g.beginPath();
        g.arc(hover[0], hover[1], Math.max(2, r), 0, Math.PI * 2);
        g.strokeStyle = tool.tool === 'erase' ? '#9ad7ff' : '#fff';
        g.lineWidth = 1.5;
        g.stroke();
      }
    } else if (tool.kind === 'faces') {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const picked = clip.mosaic?.pick || [];
      lastFaces(clip.id).forEach((f) => {
        const [x0, y0] = map.toStage(f.x - f.w / 2, f.y - f.h / 2);
        const [x1, y1] = map.toStage(f.x + f.w / 2, f.y + f.h / 2);
        const on = picked.some(([u, v]) => Math.hypot(u - f.x, v - f.y) < f.w);
        g.strokeStyle = on ? '#ff7a1a' : 'rgba(255,255,255,0.75)';
        g.lineWidth = on ? 2.5 : 1.5;
        g.setLineDash(on ? [] : [5, 4]);
        g.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
        g.setLineDash([]);
        g.fillStyle = on ? '#ff7a1a' : 'rgba(0,0,0,0.6)';
        g.font = '600 11px Inter, system-ui, sans-serif';
        const label = on ? 'Mosaic' : 'Click to add';
        const tw = g.measureText(label).width + 10;
        g.fillRect(Math.min(x0, x1), Math.min(y0, y1) - 18, tw, 16);
        g.fillStyle = on ? '#0e0f0a' : '#fff';
        g.fillText(label, Math.min(x0, x1) + 5, Math.min(y0, y1) - 6);
      });
    }
  });

  if (!tool || !clip) return null;
  const hint =
    tool.kind === 'erase'
      ? { box: 'Magic Box — drag around the object', brush: 'Smart Brush — paint over the object', erase: 'Eraser — paint to un-select' }[tool.tool]
      : tool.kind === 'pick'
        ? 'Eyedropper — click the colour to key out'
        : 'Click faces to add / remove the mosaic';

  const local = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const down = (e) => {
    if (e.button !== 0 || !map) return;
    e.preventDefault();
    e.stopPropagation();
    engine.pause();
    const [x, y] = local(e);
    const uv = map.toUV(x, y);
    if (tool.kind === 'pick') {
      const col = sampleSource(clip, uv[0], uv[1]);
      if (!col) return toast('Nothing to sample here', 'Move the playhead over the clip.');
      checkpoint();
      setAiTool(clip.id, 'chroma', { on: true, color: col }, { history: false });
      setUI({ aiTool: null });
      return toast('Key colour picked', `${col.toUpperCase()} is now transparent — fine-tune with Tolerance.`);
    }
    if (tool.kind === 'faces') {
      const f = lastFaces(clip.id).find((q) => Math.abs(q.x - uv[0]) < q.w * 0.6 && Math.abs(q.y - uv[1]) < q.h * 0.6);
      if (!f) return;
      const pick = clip.mosaic?.pick || [];
      const i = pick.findIndex(([u, v]) => Math.hypot(u - f.x, v - f.y) < f.w);
      setAiTool(clip.id, 'mosaic', { faces: 'picked', pick: i >= 0 ? pick.filter((_, j) => j !== i) : [...pick, [+f.x.toFixed(4), +f.y.toFixed(4)]] });
      return;
    }
    // erase
    checkpoint();
    const el = e.currentTarget;
    el.setPointerCapture?.(e.pointerId);
    if (tool.tool === 'box') {
      const s = uv;
      let r = [s[0], s[1], 0, 0];
      setBox(r);
      const move = (ev) => {
        const [mx, my] = local({ clientX: ev.clientX, clientY: ev.clientY, currentTarget: el });
        const q = map.toUV(mx, my);
        r = [Math.min(s[0], q[0]), Math.min(s[1], q[1]), Math.abs(q[0] - s[0]), Math.abs(q[1] - s[1])];
        setBox(r);
      };
      const up = () => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        setBox(null);
        if (r[2] > 0.005 && r[3] > 0.005) {
          const cur = getProject().clips.find((c) => c.id === clip.id)?.erase?.strokes || [];
          setAiTool(clip.id, 'erase', { on: true, applied: false, strokes: [...cur, { t: 'box', r: r.map((v) => +v.toFixed(4)) }] }, { history: false });
        }
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      return;
    }
    const stroke = { t: tool.tool === 'erase' ? 'erase' : 'brush', size: +brush.toFixed(4), pts: [uv.map((v) => +v.toFixed(4))] };
    const cur = clip.erase?.strokes || [];
    setAiTool(clip.id, 'erase', { on: true, applied: false, strokes: [...cur, stroke] }, { history: false });
    const move = (ev) => {
      const [mx, my] = local({ clientX: ev.clientX, clientY: ev.clientY, currentTarget: el });
      setHover([mx, my]);
      const q = map.toUV(mx, my).map((v) => +v.toFixed(4));
      const last = stroke.pts[stroke.pts.length - 1];
      if (Math.hypot(q[0] - last[0], q[1] - last[1]) < brush * 0.15) return;
      stroke.pts = [...stroke.pts, q];
      setAiTool(clip.id, 'erase', (E) => ({ strokes: [...(E.strokes || []).slice(0, -1), { ...stroke }] }), { history: false });
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
  };

  return (
    <div className={`aiov aiov--${tool.kind} ${tool.tool ? `aiov--${tool.tool}` : ''}`}>
      <canvas
        ref={ref}
        className="aiov__canvas"
        onPointerDown={down}
        onPointerMove={(e) => tool.kind === 'erase' && setHover(local(e))}
        onPointerLeave={() => setHover(null)}
        onDoubleClick={(e) => e.stopPropagation()}
      />
      <div className="aiov__hint">
        {inClip ? hint : 'Move the playhead over this clip'}
        <span> · Esc to finish</span>
        <button type="button" onClick={() => setUI({ aiTool: null })}>
          Done
        </button>
      </div>
    </div>
  );
}
