/*
 * Video Watermark Remover — FLARE CLEAN 1.0 workspace.
 *
 * Everything runs on this device (wm/engine.worker.js): the video is never uploaded.
 * Flow: choose a video → mark the overlay (Auto detect / Box / Brush, tracking for moving
 * overlays) → pick quality → confirm ownership → Remove (real stages, frames, ETA, device)
 * → compare before / after → Download, Add to timeline or Replace the original clip.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { setUI, useUI, useProject, getProject, toast } from '../store.js';
import { addMedia, setClip } from '../actions.js';
import { importFiles, mediaFiles } from '../engine/media.js';
import { aiTier } from '../ai/tiers.js';
import { editionByTier } from '../features.js';
import { request, cancel as cancelEngine, shutdown } from '../wm/client.js';
import { MODEL_FILES } from '../wm/model.js';
import { limitsFor, checkVideo, limitsText, remaining, countUse, resLabel } from '../wm/limits.js';
import '../wm/wm.css';

const STAGES = ['Analyzing video', 'Detecting selected regions', 'Reconstructing frames', 'Optimizing temporal consistency', 'Encoding video', 'Completed'];
const QUALITY_INFO = {
  fast: { name: 'Fast', text: 'Quickest. Borrows real background from nearby frames and fills the rest with the small Fast network — can leave artifacts on smooth, shiny surfaces.', model: 'fast' },
  balanced: { name: 'Balanced', text: 'Looks further along the shot for real background, checks it more strictly, and uses the Ultra network for the rest. Recommended.', model: 'ultra' },
  ultra: { name: 'Ultra', text: 'Widest search and the most network passes for what no frame reveals. Slowest, best on big areas.', model: 'ultra' },
};
const OK_EXT = /\.(mp4|m4v|mov|webm|mkv)$/i;
const fmtT = (s) => {
  if (!Number.isFinite(s)) return '0:00';
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1)}`;
};
const fmtEta = (s) => (s == null || !Number.isFinite(s) ? '—' : s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);
const mb = (b) => `${Math.round(b / 1e6)} MB`;

/** The File behind a project media item (imported files, or URL media such as the sample project). */
async function fileForMedia(m) {
  const f = mediaFiles.get(m.id);
  if (f) return f;
  if (!m.url) throw new Error('This media item has no file on this device.');
  const blob = await (await fetch(m.url)).blob();
  return new File([blob], /\.[a-z0-9]{2,4}$/i.test(m.name) ? m.name : `${m.name}.mp4`, { type: blob.type || 'video/mp4' });
}

function pathAt(path, t) {
  let best = path[0];
  for (const p of path) if (Math.abs(p.t - t) < Math.abs(best.t - t)) best = p;
  return best;
}
const regionAt = (r, t) => (r.path?.length ? { ...r, ...pick(pathAt(r.path, t)) } : r);
const pick = (p) => ({ x: p.x, y: p.y });

export default function WatermarkStudio({ modal }) {
  const ui = useUI((u) => u);
  const tier = aiTier(ui);
  const L = limitsFor(tier);
  const project = useProject((p) => p);
  const fromClip = modal?.clipId ? project.clips.find((c) => c.id === modal.clipId) : null;

  const [file, setFile] = useState(null);
  const [srcUrl, setSrcUrl] = useState(null);
  const [info, setInfo] = useState(null);
  const [loadErr, setLoadErr] = useState('');
  const [sourceMediaId, setSourceMediaId] = useState(null);

  // selection
  const [regions, setRegions] = useState([]); // {id, x,y,w,h, auto?, path?, weak?}
  const [brush, setBrush] = useState(null); // {data:Uint8Array, w,h,scale}
  const [tool, setTool] = useState('box');
  const [brushSize, setBrushSize] = useState(36);
  const hist = useRef({ list: [], at: -1 });
  const [, bump] = useState(0);
  const [activeId, setActiveId] = useState(null);
  const [busyMsg, setBusyMsg] = useState(''); // detect / track
  const [busyPct, setBusyPct] = useState(null);
  const [note, setNote] = useState('');

  // processing
  const [quality, setQuality] = useState(L.qualities.includes('balanced') ? 'balanced' : 'fast');
  const [cached, setCached] = useState({});
  const [owner, setOwner] = useState(false);
  const [job, setJob] = useState(null); // {stage, pct, frames, totalFrames, eta, device, label}
  const [err, setErr] = useState('');
  const [result, setResult] = useState(null); // {url, blob, stats, file}
  const [placed, setPlaced] = useState('');

  // viewer
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [split, setSplit] = useState(0.5);
  const [view, setView] = useState('edit'); // edit | compare

  const vidA = useRef(null); // original
  const vidB = useRef(null); // processed
  const stageRef = useRef(null);
  const frameRef = useRef(null);
  const boxRef = useRef(null);
  const [fit, setFit] = useState({ w: 640, h: 360 });

  /* ---------------------------------------------------------------- cleanup */
  const urls = useRef(new Set());
  const track = (u) => (urls.current.add(u), u);
  useEffect(
    () => () => {
      cancelEngine();
      shutdown(); // frees decoded frames + network sessions
      for (const u of urls.current) URL.revokeObjectURL(u);
    },
    []
  );
  const close = () => {
    if (job && job.stage < 6 && !confirm('Stop removing the watermark and close?')) return;
    setUI({ modal: null });
  };

  /* ---------------------------------------------------------------- history */
  const snapshot = useCallback((regs, br) => {
    const h = hist.current;
    h.list = h.list.slice(0, h.at + 1);
    h.list.push({ regions: regs.map((r) => ({ ...r, path: r.path })), brush: br ? { ...br, data: br.data.slice() } : null });
    if (h.list.length > 40) h.list.shift();
    h.at = h.list.length - 1;
    bump((n) => n + 1);
  }, []);
  const commit = (regs, br = brush) => {
    setRegions(regs);
    setBrush(br);
    snapshot(regs, br);
    setResultStale();
  };
  const restore = (k) => {
    const h = hist.current;
    const s = h.list[k];
    if (!s) return;
    h.at = k;
    setRegions(s.regions.map((r) => ({ ...r })));
    setBrush(s.brush ? { ...s.brush, data: s.brush.data.slice() } : null);
    bump((n) => n + 1);
  };
  const canUndo = hist.current.at > 0, canRedo = hist.current.at < hist.current.list.length - 1;
  const setResultStale = () => setErr('');

  /* ---------------------------------------------------------------- loading */
  const open = async (f, mediaId = null) => {
    setLoadErr('');
    setNote('');
    if (!f) return;
    if (/\.avi$/i.test(f.name)) return setLoadErr('AVI files can’t be decoded in the browser or the FLARE EDIT app. Convert it to MP4 (H.264) and import that.');
    if (!OK_EXT.test(f.name) && !/^video\/(mp4|quicktime|webm|x-matroska)/.test(f.type)) return setLoadErr(`${f.name} isn’t a supported video. Use MP4, MOV, WebM or MKV.`);
    setBusyMsg('Reading the video…');
    try {
      const pr = await request('probe', { file: f });
      setFile(f);
      setSourceMediaId(mediaId);
      setInfo({ ...pr, size: f.size, name: f.name });
      setSrcUrl(track(URL.createObjectURL(f)));
      setRegions([]);
      setBrush(null);
      hist.current = { list: [], at: -1 };
      snapshot([], null);
      setResult(null);
      setJob(null);
      setErr('');
      setView('edit');
      setT(0);
    } catch (e) {
      setLoadErr(e.message);
    } finally {
      setBusyMsg('');
    }
  };
  useEffect(() => {
    const m = fromClip?.mediaId && getProject().media.find((x) => x.id === fromClip.mediaId);
    if (m) fileForMedia(m).then((f) => open(f, m.id), (e) => setLoadErr(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    Promise.all(['fast', 'ultra'].map((k) => request('cached', { model: k }).then((r) => [k, r.cached]))).then((r) => setCached(Object.fromEntries(r)));
  }, []);
  const problems = info ? checkVideo(tier, info, info.size) : [];
  const left = remaining(tier);

  /* ---------------------------------------------------------------- layout */
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !info) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const aw = r.width - 30, ah = r.height - 30;
      const k = Math.min(aw / info.width, ah / info.height);
      setFit({ w: Math.max(80, Math.floor(info.width * k)), h: Math.max(45, Math.floor(info.height * k)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [info]);
  const toVideo = (e) => {
    const r = boxRef.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * info.width, y: ((e.clientY - r.top) / r.height) * info.height };
  };

  /* ---------------------------------------------------------------- playback */
  const master = () => (view === 'compare' && vidB.current ? vidB.current : vidA.current);
  useEffect(() => {
    let raf;
    const loop = () => {
      const m = master();
      if (m) {
        setT(m.currentTime);
        const other = m === vidA.current ? vidB.current : vidA.current;
        if (other && Math.abs(other.currentTime - m.currentTime) > 0.04) other.currentTime = m.currentTime;
      }
      raf = requestAnimationFrame(loop);
    };
    if (playing) raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  });
  const togglePlay = () => {
    const vs = [vidA.current, view === 'compare' ? vidB.current : null].filter(Boolean);
    if (playing) {
      vs.forEach((v) => v.pause());
      setPlaying(false);
    } else {
      const m = master();
      vs.forEach((v) => (v.currentTime = m.currentTime));
      Promise.all(vs.map((v) => v.play())).catch(() => {});
      setPlaying(true);
    }
  };
  const seek = (v) => {
    setT(v);
    for (const el of [vidA.current, vidB.current]) if (el) el.currentTime = v;
  };
  const onEnded = () => setPlaying(false);
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : stageRef.current?.requestFullscreen?.());

  /* ---------------------------------------------------------------- brush */
  const brushCanvas = useRef(null);
  const ensureBrush = () => {
    if (brush) return brush;
    const scale = Math.max(1, Math.ceil(info.width / 960));
    return { data: new Uint8Array(Math.ceil(info.width / scale) * Math.ceil(info.height / scale)), w: Math.ceil(info.width / scale), h: Math.ceil(info.height / scale), scale };
  };
  useEffect(() => {
    const c = brushCanvas.current;
    if (!c) return;
    if (!brush) {
      c.width = 1;
      c.height = 1;
      c.getContext('2d').clearRect(0, 0, 1, 1);
      return;
    }
    c.width = brush.w;
    c.height = brush.h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(brush.w, brush.h);
    for (let i = 0; i < brush.data.length; i++) if (brush.data[i]) (img.data[i * 4] = 192), (img.data[i * 4 + 1] = 84), (img.data[i * 4 + 2] = 255), (img.data[i * 4 + 3] = 140);
    ctx.putImageData(img, 0, 0);
  }, [brush, view]);
  const stamp = (b, x, y, on) => {
    const r = brushSize / 2 / b.scale, cx = x / b.scale, cy = y / b.scale;
    for (let yy = Math.max(0, Math.floor(cy - r)); yy <= Math.min(b.h - 1, Math.ceil(cy + r)); yy++) {
      for (let xx = Math.max(0, Math.floor(cx - r)); xx <= Math.min(b.w - 1, Math.ceil(cx + r)); xx++) {
        if ((xx - cx) ** 2 + (yy - cy) ** 2 <= r * r) b.data[yy * b.w + xx] = on ? 1 : 0;
      }
    }
  };

  /* ---------------------------------------------------------------- pointer */
  const drag = useRef(null);
  const onDown = (e) => {
    if (!info || job) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toVideo(e);
    if (tool === 'brush' || tool === 'erase') {
      const b = ensureBrush();
      const nb = { ...b, data: b.data };
      stamp(nb, p.x, p.y, tool === 'brush');
      drag.current = { kind: 'paint', last: p, b: nb };
      setBrush({ ...nb });
      return;
    }
    // box tool: handle / body / new
    const hit = [...regions].reverse().find((r0) => {
      const r = regionAt(r0, t);
      return p.x >= r.x - 12 && p.x <= r.x + r.w + 12 && p.y >= r.y - 12 && p.y <= r.y + r.h + 12;
    });
    if (hit) {
      const r = regionAt(hit, t);
      const corner = Math.abs(p.x - (r.x + r.w)) < 24 * (info.width / fit.w) && Math.abs(p.y - (r.y + r.h)) < 24 * (info.width / fit.w);
      setActiveId(hit.id);
      drag.current = { kind: corner ? 'resize' : 'move', id: hit.id, start: p, orig: { ...r } };
      return;
    }
    const id = `r${Date.now()}`;
    drag.current = { kind: 'new', id, start: p };
    setActiveId(id);
    setRegions((rs) => [...rs, { id, x: p.x, y: p.y, w: 1, h: 1 }]);
  };
  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const p = toVideo(e);
    const clamp = (r) => {
      const w = Math.max(4, Math.min(info.width, r.w)), h = Math.max(4, Math.min(info.height, r.h));
      return { ...r, w, h, x: Math.max(0, Math.min(info.width - w, r.x)), y: Math.max(0, Math.min(info.height - h, r.y)) };
    };
    if (d.kind === 'paint') {
      const steps = Math.ceil(Math.hypot(p.x - d.last.x, p.y - d.last.y) / Math.max(2, brushSize / 4));
      for (let s = 1; s <= steps; s++) stamp(d.b, d.last.x + ((p.x - d.last.x) * s) / steps, d.last.y + ((p.y - d.last.y) * s) / steps, tool === 'brush');
      d.last = p;
      setBrush({ ...d.b });
      return;
    }
    setRegions((rs) =>
      rs.map((r) => {
        if (r.id !== d.id) return r;
        let n;
        if (d.kind === 'new') n = clamp({ ...r, x: Math.min(d.start.x, p.x), y: Math.min(d.start.y, p.y), w: Math.abs(p.x - d.start.x), h: Math.abs(p.y - d.start.y) });
        else if (d.kind === 'move') n = clamp({ ...d.orig, x: d.orig.x + p.x - d.start.x, y: d.orig.y + p.y - d.start.y });
        else n = clamp({ ...d.orig, w: d.orig.w + p.x - d.start.x, h: d.orig.h + p.y - d.start.y });
        if (!r.path) return { ...r, ...n };
        // Tracked overlay: a correction at this frame (size applies to the whole path).
        return { ...r, w: n.w, h: n.h, path: correctPath(r.path, t, n.x, n.y) };
      })
    );
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.kind === 'paint') return commit(regions, { ...d.b, data: d.b.data.slice() });
    setRegions((rs) => {
      const next = rs.filter((r) => r.w >= 6 && r.h >= 6).map((r) => ({ ...r, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h), auto: d.kind === 'new' ? false : r.auto }));
      snapshot(next, brush);
      return next;
    });
  };

  /* ---------------------------------------------------------------- detect / track */
  const autoDetect = async () => {
    setBusyMsg('Looking for overlays that stay put while the picture changes…');
    setBusyPct(0);
    setNote('');
    try {
      const r = await request('detect', { file }, (p) => setBusyPct(p.pct));
      if (!r.boxes.length) {
        setNote(
          r.reason === 'static'
            ? 'The picture barely changes in this video, so a fixed overlay can’t be told apart from the scene. Draw a box or use the brush.'
            : 'No fixed overlay was found. If the watermark moves, draw a box around it and use Track. Otherwise mark it with a box or the brush.'
        );
      } else {
        const add = r.boxes.map((b, i) => ({ id: `a${Date.now()}${i}`, x: b.x, y: b.y, w: b.w, h: b.h, auto: true, score: b.score }));
        commit([...regions.filter((x) => !x.auto), ...add]);
        setNote(`Found ${add.length} overlay${add.length > 1 ? 's' : ''} (dashed). Check each one — remove any that aren’t a watermark, or adjust them.`);
      }
    } catch (e) {
      if (!e.cancelled) setNote(e.message);
    } finally {
      setBusyMsg('');
      setBusyPct(null);
    }
  };
  const trackRegion = async (r) => {
    setBusyMsg('Tracking the overlay through every frame…');
    setBusyPct(0);
    try {
      const cur = regionAt(r, t);
      const res = await request('track', { file, box: { x: cur.x, y: cur.y, w: r.w, h: r.h }, at: t }, (p) => setBusyPct(p.pct));
      const next = regions.map((x) => (x.id === r.id ? { ...x, path: res.path, weak: res.weak } : x));
      commit(next);
      setNote(res.weak ? `Tracked ${res.frames} frames — ${res.weak} uncertain. Use “Review” to step through them and drag the box where needed.` : `Tracked all ${res.frames} frames confidently. Scrub through to check.`);
    } catch (e) {
      if (!e.cancelled) setNote(e.message);
    } finally {
      setBusyMsg('');
      setBusyPct(null);
    }
  };
  const nextWeak = (r) => {
    const weak = r.path.filter((p) => p.c < 0.45);
    if (!weak.length) return;
    const after = weak.find((p) => p.t > t + 0.01) || weak[0];
    vidA.current?.pause();
    setPlaying(false);
    seek(after.t);
  };

  /* ---------------------------------------------------------------- process */
  const ready = info && (regions.length || brush?.data.some(Boolean)) && owner && !problems.length && left > 0 && L.qualities.includes(quality);
  const remove = async () => {
    if (!ready) return;
    vidA.current?.pause();
    setPlaying(false);
    setErr('');
    setResult(null);
    setPlaced('');
    setJob({ stage: 1, pct: 0, label: STAGES[0] });
    const started = performance.now();
    try {
      const payload = {
        file,
        quality,
        regions: regions.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h, path: r.path || null })),
        brush: brush && brush.data.some(Boolean) ? { data: brush.data.buffer.slice(0), w: brush.w, h: brush.h, scale: brush.scale } : null,
      };
      const r = await request('process', payload, (p) => setJob((j) => ({ ...j, ...p, label: p.label || j?.label, elapsed: (performance.now() - started) / 1000 })));
      const base = info.name.replace(/\.[a-z0-9]+$/i, '');
      const out = new File([r.buffer], `${base} (watermark removed).mp4`, { type: 'video/mp4' });
      const url = track(URL.createObjectURL(out));
      setResult({ url, file: out, stats: r.stats });
      setJob({ stage: 6, pct: 1, label: 'Completed', frames: r.stats.encodedFrames, totalFrames: r.stats.frames, device: r.stats.device });
      countUse();
      setView('compare');
      setSplit(0.5);
    } catch (e) {
      setJob(null);
      setErr(e.cancelled ? 'Cancelled — nothing was saved.' : e.message || 'Processing failed.');
    }
  };
  const stop = () => cancelEngine();

  const download = () => {
    const a = document.createElement('a');
    a.href = result.url;
    a.download = result.file.name;
    a.click();
  };
  const toProject = async () => {
    const [m] = await importFiles([result.file], { quiet: true });
    if (!m) throw new Error('The result couldn’t be added to the project.');
    return m;
  };
  const addToTimeline = async () => {
    try {
      const m = await toProject();
      addMedia(m.id);
      setPlaced('Added to the timeline and Project media.');
      toast('Added to timeline', result.file.name);
    } catch (e) {
      setErr(e.message);
    }
  };
  const replaceClip = async () => {
    try {
      const m = await toProject();
      const id = fromClip.id;
      setClip(id, (c) => {
        c.mediaId = m.id;
        c.name = m.name;
      });
      setPlaced('The original clip now uses the cleaned video — Undo (Ctrl+Z) puts the original back.');
      toast('Clip replaced', 'Undo (Ctrl+Z) restores the original.');
    } catch (e) {
      setErr(e.message);
    }
  };
  const resetAll = () => {
    if (job && job.stage < 6) return;
    commit([], null);
    setResult(null);
    setJob(null);
    setErr('');
    setPlaced('');
    setView('edit');
    setNote('');
  };

  /* ---------------------------------------------------------------- keyboard */
  useEffect(() => {
    const k = (e) => {
      // The workspace owns the keyboard while open: editor shortcuts (Delete clip, Space play,
      // Ctrl+Z on the project…) must not fire underneath it.
      e.stopPropagation();
      if (e.target.closest?.('input[type=text],textarea')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) canRedo && restore(hist.current.at + 1);
        else canUndo && restore(hist.current.at - 1);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && activeId && !job) {
        commit(regions.filter((r) => r.id !== activeId));
        setActiveId(null);
      } else if (e.key === ' ' && info) {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'Escape' && !document.fullscreenElement) close();
    };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  });

  /* ---------------------------------------------------------------- media list */
  const projectVideos = useMemo(() => project.media.filter((m) => m.type === 'video' && (mediaFiles.get(m.id) || m.url)), [project.media]);
  const openMedia = (m) => {
    setBusyMsg('Reading the video…');
    fileForMedia(m).then((f) => open(f, m.id), (e) => (setLoadErr(e.message), setBusyMsg('')));
  };
  const fileInput = useRef(null);
  const [dragOver, setDragOver] = useState(false);

  const stageIdx = job ? Math.max(0, Math.min(5, (job.stage || 1) - 1)) : -1;
  const running = job && job.stage < 6;
  const overall = job ? (job.stage >= 6 ? 1 : [0, 0.02, 0.06, 0.06, 0.88, 0.9][job.stage - 1] + (job.pct || 0) * [0.02, 0.04, 0.82, 0.02, 0.1, 0][job.stage - 1]) : 0;

  return (
    <div className="wms" role="dialog" aria-modal="true" aria-label="Video Watermark Remover">
      <header className="wms__top">
        <div className="wms__brand">
          <span className="wms__logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="2.5" />
              <path d="M13.5 14.5h4M15 9.5l-4.5 6" />
              <path d="M6.5 8.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" />
            </svg>
          </span>
          <div>
            <h2>Video Watermark Remover</h2>
            <p>FLARE CLEAN 1.0 · runs on this device · your video is never uploaded</p>
          </div>
        </div>
        <div className="wms__plan">
          <b>{editionByTier(tier).name}</b>
          <span>{limitsText(tier)}</span>
          {L.monthly !== Infinity && <em>{left} left this month</em>}
        </div>
        <button className="wms__x" onClick={close} aria-label="Close">
          ×
        </button>
      </header>

      <div className="wms__body">
        {/* ------------------------------------------------------------ stage */}
        <main className="wms__main">
          <div
            ref={stageRef}
            className={`wms__stage ${dragOver ? 'is-drop' : ''}`}
            onDragOver={(e) => (e.preventDefault(), setDragOver(true))}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (!running) open(e.dataTransfer.files?.[0]);
            }}
          >
            {!info ? (
              <div className="wms__empty">
                <div className="wms__drop">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
                  </svg>
                  <b>{busyMsg || 'Drop a video here'}</b>
                  <span>MP4, MOV, WebM or MKV · {limitsText(tier)}</span>
                  <button className="wms-btn wms-btn--go" disabled={!!busyMsg} onClick={() => fileInput.current.click()}>
                    Import video
                  </button>
                  <input ref={fileInput} type="file" accept="video/mp4,video/quicktime,video/webm,video/x-matroska,.mkv,.mov,.mp4,.webm,.m4v" hidden onChange={(e) => open(e.target.files?.[0])} />
                  {loadErr && <p className="wms-err">{loadErr}</p>}
                </div>
                {projectVideos.length > 0 && (
                  <div className="wms__proj">
                    <h4>Or pick from Project media</h4>
                    <div className="wms__projgrid">
                      {projectVideos.map((m) => (
                        <button key={m.id} className="wms__projitem" disabled={!!busyMsg} onClick={() => openMedia(m)}>
                          {m.thumb && <img src={m.thumb} alt="" />}
                          <span>{m.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="wms__scroll" style={{ '--z': zoom }}>
                <div ref={frameRef} className="wms__frame" style={{ width: fit.w * zoom, height: fit.h * zoom }}>
                  <video ref={vidA} src={srcUrl} muted={view === 'compare'} playsInline preload="auto" onEnded={onEnded} onLoadedData={(e) => (e.currentTarget.currentTime = t)} />
                  {view === 'compare' && result && (
                    <>
                      <div className="wms__after" style={{ clipPath: `inset(0 0 0 ${split * 100}%)` }}>
                        <video ref={vidB} src={result.url} playsInline preload="auto" onEnded={onEnded} />
                      </div>
                      <div className="wms__split" style={{ left: `${split * 100}%` }}>
                        <span>Original</span>
                        <i />
                        <span>FLARE CLEAN</span>
                      </div>
                      <input className="wms__splitter" type="range" min="0" max="1" step="0.001" value={split} onChange={(e) => setSplit(+e.target.value)} aria-label="Before / after position" />
                    </>
                  )}
                  {view === 'edit' && (
                    <div ref={boxRef} className={`wms__ov wms__ov--${tool}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
                      <canvas ref={brushCanvas} className="wms__brush" />
                      <svg viewBox={`0 0 ${info.width} ${info.height}`} preserveAspectRatio="none">
                        {regions.map((r0) => {
                          const r = regionAt(r0, t);
                          const pt = r0.path ? pathAt(r0.path, t) : null;
                          const weak = pt && pt.c < 0.45;
                          return (
                            <g key={r0.id} className={`wms__rect ${r0.auto ? 'is-auto' : ''} ${activeId === r0.id ? 'is-on' : ''} ${weak ? 'is-weak' : ''} ${r0.path ? 'is-tracked' : ''}`}>
                              <rect x={r.x} y={r.y} width={r0.w} height={r0.h} vectorEffect="non-scaling-stroke" />
                              <rect className="wms__handle" x={r.x + r0.w - info.width / 120} y={r.y + r0.h - info.width / 120} width={info.width / 60} height={info.width / 60} vectorEffect="non-scaling-stroke" />
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {info && (
            <div className="wms__transport">
              <button className="wms-icon" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
                {playing ? (
                  <svg viewBox="0 0 16 16" fill="currentColor"><rect x="3.5" y="3" width="3" height="10" rx="1" /><rect x="9.5" y="3" width="3" height="10" rx="1" /></svg>
                ) : (
                  <svg viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 2.8v10.4a.6.6 0 0 0 .9.5l8.2-5.2a.6.6 0 0 0 0-1L5.4 2.3a.6.6 0 0 0-.9.5z" /></svg>
                )}
              </button>
              <span className="wms__tc">{fmtT(t)} / {fmtT(info.duration)}</span>
              <input className="wms__scrub" type="range" min="0" max={info.duration} step="0.001" value={t} onChange={(e) => seek(+e.target.value)} aria-label="Scrub" />
              <div className="wms-seg wms-seg--sm" role="group" aria-label="Zoom">
                {[1, 2, 4].map((z) => (
                  <button key={z} className={zoom === z ? 'is-on' : ''} onClick={() => setZoom(z)}>
                    {z}×
                  </button>
                ))}
              </div>
              {result && (
                <div className="wms-seg wms-seg--sm" role="group" aria-label="View">
                  <button className={view === 'edit' ? 'is-on' : ''} onClick={() => (setView('edit'), setPlaying(false), vidB.current?.pause())}>
                    Selection
                  </button>
                  <button className={view === 'compare' ? 'is-on' : ''} onClick={() => (setView('compare'), setPlaying(false), vidA.current?.pause())}>
                    Before / after
                  </button>
                </div>
              )}
              <button className="wms-icon" onClick={fullscreen} aria-label="Full screen" title="Full screen">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" /></svg>
              </button>
            </div>
          )}
        </main>

        {/* ------------------------------------------------------------ side */}
        <aside className="wms__side">
          {info && (
            <section className="wms-card">
              <h3>
                <span>1</span> Video
                <button className="wms-link" disabled={running} onClick={() => (setInfo(null), setFile(null), setResult(null), setJob(null))}>
                  Change
                </button>
              </h3>
              <p className="wms__file" title={info.name}>{info.name}</p>
              <dl className="wms__meta">
                <div><dt>Size</dt><dd>{info.width}×{info.height}</dd></div>
                <div><dt>Frame rate</dt><dd>{info.fps} fps</dd></div>
                <div><dt>Length</dt><dd>{fmtT(info.duration)}</dd></div>
                <div><dt>Audio</dt><dd>{info.audio ? `${info.audio.codec} · kept` : 'none'}</dd></div>
              </dl>
              {problems.map((p) => (
                <p key={p.key} className="wms-err">{p.text}</p>
              ))}
            </section>
          )}

          {info && (
            <section className="wms-card">
              <h3><span>2</span> Mark the watermark</h3>
              <button className="wms-btn wms-btn--wide" disabled={!!busyMsg || running} onClick={autoDetect}>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3" /><path d="M8 5.5l.7 1.8 1.8.7-1.8.7L8 10.5l-.7-1.8L5.5 8l1.8-.7z" /></svg>
                Auto detect
              </button>
              <div className="wms-seg" role="group" aria-label="Tool">
                {[
                  ['box', 'Box'],
                  ['brush', 'Brush'],
                  ['erase', 'Eraser'],
                ].map(([id, l]) => (
                  <button key={id} className={tool === id ? 'is-on' : ''} onClick={() => (setTool(id), setView('edit'))}>
                    {l}
                  </button>
                ))}
              </div>
              {(tool === 'brush' || tool === 'erase') && (
                <label className="wms__range">
                  Brush size <b>{brushSize}px</b>
                  <input type="range" min="6" max="200" value={brushSize} onChange={(e) => setBrushSize(+e.target.value)} />
                </label>
              )}
              <div className="wms__undo">
                <button className="wms-btn wms-btn--sm" disabled={!canUndo || running} onClick={() => restore(hist.current.at - 1)}>Undo</button>
                <button className="wms-btn wms-btn--sm" disabled={!canRedo || running} onClick={() => restore(hist.current.at + 1)}>Redo</button>
                <button className="wms-btn wms-btn--sm" disabled={running || (!regions.length && !brush)} onClick={resetAll}>Reset</button>
              </div>
              {busyMsg && (
                <div className="wms__busy">
                  <span>{busyMsg}</span>
                  <i><b style={{ width: `${(busyPct || 0) * 100}%` }} /></i>
                  <button className="wms-link" onClick={stop}>Cancel</button>
                </div>
              )}
              {note && <p className="wms-note">{note}</p>}
              {regions.length > 0 && (
                <ul className="wms__regions">
                  {regions.map((r, i) => (
                    <li key={r.id} className={activeId === r.id ? 'is-on' : ''} onClick={() => setActiveId(r.id)}>
                      <span>
                        {r.auto ? 'Detected' : 'Box'} {i + 1} · {r.w}×{r.h}
                        {r.path && <em>{r.weak ? ` · tracked, ${r.weak} uncertain` : ' · tracked'}</em>}
                      </span>
                      <div>
                        {r.path?.some((p) => p.c < 0.45) && (
                          <button className="wms-link" onClick={(e) => (e.stopPropagation(), nextWeak(r))}>Review</button>
                        )}
                        <button className="wms-link" disabled={!!busyMsg || running} onClick={(e) => (e.stopPropagation(), trackRegion(r))} title="For a watermark that moves: follow it through the video from this frame">
                          {r.path ? 'Re-track' : 'Track'}
                        </button>
                        {r.path && (
                          <button className="wms-link" onClick={(e) => (e.stopPropagation(), commit(regions.map((x) => (x.id === r.id ? { ...x, path: null, weak: 0 } : x))))}>Untrack</button>
                        )}
                        <button className="wms-link wms-link--x" aria-label="Remove box" disabled={running} onClick={(e) => (e.stopPropagation(), commit(regions.filter((x) => x.id !== r.id)))}>×</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="wms-hint">Drag on the video to draw a box; drag a box to move it, its corner to resize. Moving watermark? Draw the box on one frame, then Track. Del removes the selected box.</p>
            </section>
          )}

          {info && (
            <section className="wms-card">
              <h3><span>3</span> Quality</h3>
              <div className="wms__qual">
                {Object.entries(QUALITY_INFO).map(([id, q]) => {
                  const allowed = L.qualities.includes(id);
                  const need = !allowed && [2, 3].find((tt) => limitsFor(tt).qualities.includes(id));
                  return (
                    <button key={id} className={`wms__q ${quality === id ? 'is-on' : ''}`} disabled={running} onClick={() => (allowed ? setQuality(id) : setUI({ modal: { type: 'upgrade', label: `${q.name} watermark removal`, edition: editionByTier(need).id } }))}>
                      <b>
                        {q.name}
                        {!allowed && <em className="wms__lock">{editionByTier(need).short}</em>}
                      </b>
                      <span>{q.text}</span>
                      <small>
                        Network {MODEL_FILES[q.model].bytes > 1e8 ? 'Ultra' : 'Fast'} · {cached[q.model] ? 'on this device' : `${mb(MODEL_FILES[q.model].bytes)} one-time download`}
                      </small>
                    </button>
                  );
                })}
              </div>
              <p className="wms-hint">Output keeps the original {info.width}×{info.height} size and {info.fps} fps{info.audio ? ', with the audio copied' : ''}. Resolution is never reduced.</p>
            </section>
          )}

          {info && (
            <section className="wms-card">
              <h3><span>4</span> Remove</h3>
              <label className="wms__owner">
                <input type="checkbox" checked={owner} disabled={running} onChange={(e) => setOwner(e.target.checked)} />
                <span>
                  I own this video or have permission to edit it, and the marked overlay is mine to remove (e.g. my own logo, a preview stamp, a timestamp). I’m not removing an AI-content label, content credentials or someone else’s copyright notice.
                </span>
              </label>
              {left <= 0 && <p className="wms-err">You’ve used this month’s {L.monthly === 1 ? 'video' : `${L.monthly} videos`} on {editionByTier(tier).name}. It resets on the 1st, or upgrade for more.</p>}
              {!running && (
                <button className="wms-btn wms-btn--go wms-btn--wide" disabled={!ready || !!busyMsg} onClick={remove}>
                  Remove watermark
                </button>
              )}
              {!ready && !running && info && (
                <p className="wms-hint">
                  {!regions.length && !brush?.data.some(Boolean) ? 'Mark the watermark first. ' : ''}
                  {!owner ? 'Confirm you may edit this video. ' : ''}
                </p>
              )}
              {job && (
                <div className={`wms-prog ${job.stage >= 6 ? 'is-done' : ''}`} role="status" aria-live="polite">
                  <div className="wms-prog__top">
                    <strong>{job.label || STAGES[stageIdx]}</strong>
                    <b>{Math.round(overall * 100)}%</b>
                  </div>
                  <div className="wms-prog__bar"><span style={{ width: `${overall * 100}%` }} /></div>
                  <p className="wms-prog__sub">
                    {job.totalFrames ? `${job.frames ?? 0} / ${job.totalFrames} frames` : 'Preparing…'}
                    {running && job.eta != null && ` · about ${fmtEta(job.eta)} left`}
                    {job.device && ` · ${job.device === 'webgpu' ? 'GPU (WebGPU)' : 'CPU (WebAssembly)'}`}
                    {job.modelRuns != null && running && ` · ${job.modelRuns} network fills`}
                  </p>
                  <ol className="wms-steps">
                    {STAGES.map((s, i) => (
                      <li key={s} className={i < stageIdx || job.stage >= 6 ? 'is-done' : i === stageIdx ? 'is-now' : ''}>
                        <i />
                        {s}
                      </li>
                    ))}
                  </ol>
                  {running && (
                    <button className="wms-btn wms-btn--wide" onClick={stop}>
                      Cancel
                    </button>
                  )}
                </div>
              )}
              {err && <p className="wms-err">{err}</p>}
            </section>
          )}

          {result && (
            <section className="wms-card wms-card--result">
              <h3><span>5</span> Result</h3>
              <dl className="wms__meta">
                <div><dt>Frames</dt><dd>{result.stats.encodedFrames} / {result.stats.frames}</dd></div>
                <div><dt>Time</dt><dd>{result.stats.seconds} s</dd></div>
                <div><dt>Size</dt><dd>{result.stats.width}×{result.stats.height}</dd></div>
                <div><dt>Audio</dt><dd>{result.stats.audio}</dd></div>
                <div><dt>Real background</dt><dd>{result.stats.propagatedShare}%</dd></div>
                <div><dt>Network fill</dt><dd>{result.stats.modelShare}%</dd></div>
              </dl>
              <p className="wms-hint">Check the result with Before / after — dense texture or fast motion behind a large watermark can still leave soft areas.</p>
              <div className="wms__actions">
                <button className="wms-btn wms-btn--go" onClick={download}>Download MP4</button>
                <button className="wms-btn" onClick={addToTimeline}>Add to timeline</button>
                {fromClip && sourceMediaId === fromClip.mediaId && (
                  <button className="wms-btn" onClick={replaceClip}>Replace original clip</button>
                )}
              </div>
              {placed && <p className="wms-ok">{placed}</p>}
            </section>
          )}

          {!info && (
            <section className="wms-card">
              <h3>How it works</h3>
              <ol className="wms__how">
                <li>Choose a video you own or may edit.</li>
                <li>Auto detect the overlay, or mark it with a box or the brush. Moving overlays can be tracked.</li>
                <li>FLARE CLEAN rebuilds what’s behind it from nearby frames, and fills the rest with its network — on this device.</li>
                <li>Compare before / after, then download or put it on your timeline.</li>
              </ol>
              <p className="wms-hint">Up to {resLabel(L.shortSide)} on {editionByTier(tier).name}. Not for AI-content labels, content credentials or other people’s copyright notices.</p>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

/**
 * A manual correction of a tracked path at time t: the nearest entry moves to (x, y) and is
 * trusted; the uncertain entries around it are re-interpolated between trusted neighbours.
 */
function correctPath(path, t, x, y) {
  const P = path.map((p) => ({ ...p }));
  let k = 0;
  for (let i = 0; i < P.length; i++) if (Math.abs(P[i].t - t) < Math.abs(P[k].t - t)) k = i;
  P[k] = { ...P[k], x: Math.round(x), y: Math.round(y), c: 1, fixed: true };
  const strong = (i) => P[i].c >= 0.45;
  for (const dir of [-1, 1]) {
    let j = k + dir;
    while (j >= 0 && j < P.length && !strong(j)) j += dir;
    const end = j >= 0 && j < P.length ? j : null;
    const from = k, to = end ?? (dir < 0 ? 0 : P.length - 1);
    for (let i = from + dir; dir < 0 ? i > to : i < to; i += dir) {
      if (strong(i)) break;
      const a = end == null ? 0 : (i - from) / (end - from);
      P[i].x = Math.round(P[from].x + (end == null ? 0 : (P[end].x - P[from].x) * a));
      P[i].y = Math.round(P[from].y + (end == null ? 0 : (P[end].y - P[from].y) * a));
      P[i].c = 0.5; // reviewed: follows the user's correction
    }
  }
  return P;
}
