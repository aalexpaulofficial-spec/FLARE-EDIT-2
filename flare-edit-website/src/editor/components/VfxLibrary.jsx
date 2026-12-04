/*
 * UI for the 5 viral video effects (claude-video-effects by @vibha.in.progress, MIT):
 * live previews rendered on your own footage, the effects browser, the FLARE 1.0
 * picker and the Inspector controls. Original effect names are kept everywhere.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useUI, setUI, useProject, getProject, getUI } from '../store.js';
import { applyEffect, setClip } from '../actions.js';
import { VFX, VFX_LOOKS, renderVfx, loadVfxCards, vfxName } from '../engine/vfx/index.js';
import { ensureFxFonts } from '../engine/vfx/core.js';
import { aiHooks, engine } from '../engine/engine.js';
import { DRAG_TYPE } from './Panels.jsx';

/* ---------------- a still frame of your footage (+ person mask) ---------------- */
const frames = new Map();
async function frameFor(media) {
  const key = media ? media.id : 'demo';
  if (frames.has(key)) return frames.get(key);
  const p = (async () => {
    let src;
    if (media?.type === 'video') {
      const v = document.createElement('video');
      v.muted = true;
      v.src = media.url;
      await new Promise((r) => {
        v.onloadeddata = r;
        v.onerror = r;
      });
      v.currentTime = Math.min((media.duration || v.duration || 1) * 0.4, (media.duration || 1) - 0.1);
      await new Promise((r) => {
        v.onseeked = r;
        setTimeout(r, 2000);
      });
      src = v;
    } else {
      const im = new Image();
      im.src = media?.type === 'image' ? media.url : '/stock/people-smile.jpg';
      await im.decode().catch(() => {});
      src = im;
    }
    const sw = src.videoWidth || src.naturalWidth || 1280;
    const sh = src.videoHeight || src.naturalHeight || 720;
    const W = 640;
    const H = Math.round((W * sh) / sw);
    const frame = document.createElement('canvas');
    frame.width = W;
    frame.height = H;
    frame.getContext('2d').drawImage(src, 0, 0, W, H);
    let mask = null;
    try {
      const rt = await import('../ai/runtime.js');
      await rt.loadSegmenter();
      const pm = aiHooks.personMask?.({ id: `vfxprev:${key}` }, frame);
      if (pm) {
        mask = document.createElement('canvas');
        mask.width = W;
        mask.height = H;
        mask.getContext('2d').drawImage(pm, 0, 0, W, H);
      }
    } catch {
      /* no segmentation: effects draw in front */
    }
    const cards = media ? await loadVfxCards(media) : null;
    await ensureFxFonts();
    return { frame, mask, cards: cards?.length ? cards : null, W, H };
  })();
  frames.set(key, p);
  return p;
}

/** Live, looping render of one effect on a frame of your footage. */
export function VfxPreview({ name, o = {}, media = null, dur = 3, className = '' }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(null);
  useEffect(() => {
    let live = true;
    frameFor(media).then((f) => live && setReady(f));
    return () => {
      live = false;
    };
  }, [media]);
  const oKey = JSON.stringify(o);
  useEffect(() => {
    if (!ready || !ref.current || !name) return;
    const c = ref.current;
    c.width = ready.W;
    c.height = ready.H;
    const g = c.getContext('2d');
    const L = document.createElement('canvas');
    L.width = ready.W;
    L.height = ready.H;
    let raf = 0;
    let t0 = 0;
    const opts = JSON.parse(oKey);
    const tick = (now) => {
      t0 ||= now;
      const t = ((now - t0) / 1000) % (dur + 0.8);
      const lg = L.getContext('2d');
      lg.clearRect(0, 0, L.width, L.height);
      lg.drawImage(ready.frame, 0, 0);
      if (t < dur) renderVfx({ clipId: `prev:${name}:${oKey}`, list: [{ id: 'p', name, o: opts, lt: t, d: dur }], L, mask: ready.mask, W: L.width, H: L.height, t, cards: ready.cards });
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(L, 0, 0);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready, name, oKey, dur]);
  return (
    <div className={`vfxp ${className}`}>
      <canvas ref={ref} />
      {!ready && <span className="vfxp__wait">Preparing preview…</span>}
    </div>
  );
}

/* ---------------- option fields ---------------- */
const LABEL = { text: 'Text', title: 'Title', color: 'Colour (#hex)', zoom: 'Zoom', count: 'Count', grade: 'Grade', lines: 'Lines', from: 'From', to: 'To', hl: 'Highlight word', pill: 'Pill', name: 'Name', handle: 'Handle', sub: 'Subtitle', total: 'Total', label: 'Label', item: 'Item', others: 'Others', turns: 'Turns' };
export function VfxFields({ def, o, onChange }) {
  const keys = Object.keys(def.opts || {});
  if (!keys.length) return <p className="vfx-hint">This effect has no text options — it works from your footage.</p>;
  return (
    <div className="vfx-fields">
      {keys.map((k) =>
        k === 'grade' ? (
          <label key={k}>
            <span>{LABEL[k] || k}</span>
            <select value={o[k] ?? def.opts[k]} onChange={(e) => onChange({ ...o, [k]: e.target.value })}>
              {['moody', 'bw', 'warm', 'cool', 'pop'].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
        ) : (
          <label key={k}>
            <span>{LABEL[k] || k}</span>
            <input value={o[k] ?? def.opts[k] ?? ''} placeholder={def.opts[k] || 'default'} onChange={(e) => onChange({ ...o, [k]: e.target.value })} />
          </label>
        ),
      )}
      {keys.some((k) => (def.opts[k] || '').includes('|')) && <p className="vfx-hint">Use | between lines or items, like the original pack.</p>}
    </div>
  );
}

const ALL = [...VFX.map((v) => ({ ...v, id: v.name })), ...VFX_LOOKS.map((l) => ({ ...l, id: l.name, n: '✦', look: true }))];
const defOf = (item) => (item.look ? { ...VFX.find((v) => v.name === item.of), name: item.of } : item);

function useSearch(q) {
  return useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? ALL.filter((v) => v.name.includes(s) || v.desc.toLowerCase().includes(s)) : ALL;
  }, [q]);
}

/* ---------------- preview modal (editor) ---------------- */
export function VfxPreviewModal({ modal }) {
  const item = ALL.find((x) => x.id === modal.item);
  const sel = useUI((u) => u.selectedId);
  const clip = useProject((p) => p.clips.find((c) => c.id === sel));
  const media = useProject((p) => (clip ? p.media.find((m) => m.id === clip.mediaId) : null));
  const [o, setO] = useState(() => (item?.look ? { look: item.look, ...item.opts } : {}));
  const [dur, setDur] = useState(3);
  if (!item) return null;
  const def = defOf(item);
  const close = () => setUI({ modal: null });
  const canApply = clip && ['video', 'image'].includes(clip.kind);
  return (
    <div className="modal-scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal fxpv fxpv--title" role="dialog" aria-modal="true" aria-label={`${item.name} preview`}>
        <button className="modal__x" onClick={close} aria-label="Close">
          ×
        </button>
        <h2 className="fxpv__title">
          {typeof item.n === 'number' ? `${item.n}. ` : ''}
          {item.name}
        </h2>
        <p className="fxpv__sub">
          {item.desc} — rendered live on {media ? `your clip “${media.name}”` : 'a demo shot'}
          {media ? '' : ' (select a clip to preview it on your own footage)'}.
        </p>
        <div className="fxpv__cols">
          <div className="fxpv__stage">
            <VfxPreview name={def.name} o={o} media={media} dur={dur} className="vfxp--modal" />
          </div>
          <div className="fxpv__form">
            <VfxFields def={def} o={o} onChange={setO} />
            <label className="fxpv__row">
              <span>Length</span>
              <input type="range" min="1" max="6" step="0.1" value={dur} onChange={(e) => setDur(+e.target.value)} />
              <em>{dur.toFixed(1)}s</em>
            </label>
          </div>
        </div>
        <div className="fxpv__foot">
          <span className="fxpv__hint">{canApply ? `Adds ${dur.toFixed(1)}s of ${item.name} at the playhead on “${clip.name}”.` : 'Select a video or image clip on the timeline to apply it.'}</span>
          <button className="btn btn--ghost" onClick={close}>
            Close
          </button>
          <button
            className="btn btn--primary"
            disabled={!canApply}
            onClick={() => {
              applyEffect(clip.id, `vfx:${def.name}`, { dur, o, at: Math.max(clip.start, Math.min(engine.t, clip.start + (clip.out - clip.in) - 0.5)) });
              close();
            }}
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Inspector: timing + options of one applied effect ---------------- */
export function VfxInspectorRow({ clip, fx, dur, onRemove }) {
  const name = vfxName(fx.type);
  const def = VFX.find((v) => v.name === name);
  if (!def) return null;
  const set = (fn) => setClip(clip.id, (c) => fn(c.effects.find((e) => e.id === fx.id)));
  const start = fx.start ?? 0;
  const len = fx.dur ?? dur;
  return (
    <div className="vfx-insp">
      <div className="vfx-insp__head">
        <b>
          {def.n}. {def.name}
        </b>
        <button className="fx-row__x" onClick={onRemove} title="Remove effect" aria-label="Remove effect">
          ×
        </button>
      </div>
      <label className="vfx-insp__row">
        <span>Starts</span>
        <input type="range" min="0" max={Math.max(0, dur - 0.3)} step="0.05" value={start} onChange={(e) => set((x) => (x.start = Math.min(+e.target.value, dur - 0.3)))} />
        <em>{start.toFixed(2)}s</em>
      </label>
      <label className="vfx-insp__row">
        <span>Length</span>
        <input type="range" min="0.3" max={Math.max(0.3, dur - start)} step="0.05" value={len} onChange={(e) => set((x) => (x.dur = +e.target.value))} />
        <em>{len.toFixed(2)}s</em>
      </label>
      <VfxFields def={def} o={fx.o || {}} onChange={(o) => set((x) => (x.o = o))} />
    </div>
  );
}

/* ---------------- FLARE 1.0: choose the effects for the AI edit ---------------- */
const TITLES = { orbit: ['Orbit', ''], 'lean-in': ['Lean', 'In'], 'backdrop-word': ['Backdrop', 'Word'], spotlight: ['Spot', 'light'], 'glass-widgets': ['Glass', 'Widgets'] };
export function VfxPicker({ picks, onPicks, auto, onAuto, media }) {
  const toggle = (n) => onPicks(picks.includes(n) ? picks.filter((x) => x !== n) : [...picks, n]);
  return (
    <section className="lz-fx5">
      <span className="lz-fx5__pill">✦ FLARE 1.0</span>
      <h2 className="lz-fx5__title">Choose Your Effects</h2>
      <p className="lz-fx5__sub">Viral video effects from claude-video-effects — they follow your face and sit behind you. Pick one or more, or name them in your prompt.</p>
      <div className="lz-fx5__row">
        {VFX.map((v) => {
          const on = picks.includes(v.name);
          const [a, b] = TITLES[v.name] || [v.name, ''];
          return (
            <button key={v.name} className={`lz-fx5__card ${on ? 'is-on' : ''}`} onClick={() => toggle(v.name)} aria-pressed={on} title={v.desc}>
              <VfxPreview name={v.name} media={media} dur={3} className="lz-fx5__prev" />
              <span className="lz-fx5__shade" />
              {on && <span className="lz-fx5__check">✓</span>}
              <span className="lz-fx5__name">
                {a}
                {b && <em>{b}</em>}
              </span>
              <span className="lz-fx5__desc">
                <i>{v.name}</i>
                {v.desc}
              </span>
            </button>
          );
        })}
      </div>
      <div className="lz-fx5__foot">
        <label className="lz-vfx__auto">
          <input type="checkbox" checked={auto} onChange={(e) => onAuto(e.target.checked)} />
          <span>Let FLARE 1.0 add the effects that fit this video</span>
        </label>
        <span className="lz-fx5__hint">
          Try: <i>“orbit from 3 to 6 seconds”</i> · <i>“spotlight when I say ‘watch’”</i> · <i>“backdrop-word with the word CLAUDE”</i>
        </span>
      </div>
    </section>
  );
}
void getUI;
