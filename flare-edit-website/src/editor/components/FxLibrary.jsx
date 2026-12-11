import { useEffect, useRef, useState } from 'react';
import { isFav, toggleFav, bumpUse, useLibVersion } from './libcats.js';
import { useUI, setUI, getProject } from '../store.js';
import { applyEffect, applyTransition, addTitle, setClip, select, addSplitClip } from '../actions.js';
import { splitById, polyBox, polyLabel, slotMotion } from '../splits.js';
import { effectById, transitionById, TITLE_TEMPLATES, TITLE_ANIMATIONS, FONTS, FX_DEMO, DEMO_POOL } from '../library.js';
import { FX_COMPOSERS, renderTransition, drawCover } from '../engine/fxpack.js';
import '../engine/fxpack2.js';
import '../engine/fxpack3.js';
import '../engine/fxpack4.js';
import '../engine/fxpack5.js';
import '../engine/flarepack.js';
import '../engine/artpack.js';
import { PlanTag } from './ui.jsx';
import { engine } from '../engine/engine.js';

/* ------------------------------------------------------------------ */
/* Demo pictures (royalty-free, bundled in /public/stock)              */
/* ------------------------------------------------------------------ */
const imgs = new Map();
export function loadImg(src) {
  if (!imgs.has(src)) {
    imgs.set(
      src,
      new Promise((res) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = () => res(null);
        im.src = src;
      }),
    );
  }
  return imgs.get(src);
}

/** A W×H frame of `img` (cover-cropped), as a canvas. */
function frameOf(img, W, H, key) {
  const c = (frameOf.c ||= new Map()).get(key) || document.createElement('canvas');
  frameOf.c.set(key, c);
  if (c.width !== W || c.height !== H) {
    c.width = W;
    c.height = H;
    c.done = null;
  }
  if (c.done !== img) {
    const g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    if (img) drawCover(g, img, 0, 0, W, H);
    c.done = img;
  }
  return c;
}

/** Fake host so the engine's title renderer can draw into any canvas. */
function drawTitle(ctx, text, W, H, local, dur) {
  engine.drawText.call({ W, H }, ctx, { text }, local, dur, { x: 0, y: 0, w: W, h: H });
}

/**
 * Paint one frame of a library item. kind: effect | transition | title.
 * `t` = seconds into the animation, `p` = transition progress override.
 */
export function paintItem(ctx, kind, item, W, H, t, { p, imgs: pics, text, dur = 4, thumb = false } = {}) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (kind === 'effect') {
    const F = frameOf(pics[0], W, H, `e:${W}`);
    FX_COMPOSERS[item.compose]?.(ctx, F, W, H, t);
  } else if (kind === 'transition') {
    const A = frameOf(pics[0], W, H, `a:${W}`);
    const B = frameOf(pics[1], W, H, `b:${W}`);
    renderTransition(ctx, item.id, A, B, p ?? 0.5, W, H, t);
  } else {
    if (pics?.[0]) {
      ctx.drawImage(frameOf(pics[0], W, H, `t:${W}`), 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, 0, W, H);
    } else {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#34353a');
      g.addColorStop(1, '#26272b');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    const tx = text || item.text;
    // library thumbnails: show designed titles big and centred (real size in the preview window / video)
    drawTitle(ctx, thumb && tx.design ? { ...tx, size: (tx.size || 100) * (item.thumbScale ?? 2.4), x: 0.5, y: 0.5 } : tx, W, H, t, dur);
  }
  ctx.restore();
}

/** Which demo pictures an item uses (varied across the grid, like the reference). */
function demoFor(kind, item, index) {
  if (kind === 'effect') return [item.demo || FX_DEMO[0]];
  if (kind === 'transition') {
    if (Array.isArray(item.demo)) return item.demo;
    const n = DEMO_POOL.length;
    return [DEMO_POOL[(index * 3) % n], DEMO_POOL[(index * 3 + 13) % n]];
  }
  return item.demo ? [item.demo] : [];
}

/* ------------------------------------------------------------------ */
/* Library card — reference look: rounded thumbnail, pink gem, icon    */
/* ------------------------------------------------------------------ */
const Gem = () => (
  <svg className="fxc__gem" viewBox="0 0 20 16" aria-hidden="true">
    <defs>
      <linearGradient id="fxgem" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffb3e1" />
        <stop offset=".55" stopColor="#ff6fc0" />
        <stop offset="1" stopColor="#e2479f" />
      </linearGradient>
    </defs>
    <path d="M5 1h10l4 4.5L10 15 1 5.5z" fill="url(#fxgem)" />
    <path d="M1 5.5h18M7 1 5.5 5.5 10 15l4.5-9.5L13 1" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth=".8" />
  </svg>
);

const shorten = (s, n = 18) => (s.length <= n ? s : `${s.slice(0, Math.ceil(n / 2) - 1)}…${s.slice(-Math.floor(n / 2) + 1)}`);

function FavStar({ kind, id, name }) {
  useLibVersion();
  const on = isFav(kind, id);
  return (
    <button
      type="button"
      className={`fxc__fav ${on ? 'is-on' : ''}`}
      title={on ? 'Remove from Favorites' : 'Add to Favorites'}
      aria-label={`${on ? 'Remove' : 'Add'} ${name} ${on ? 'from' : 'to'} Favorites`}
      aria-pressed={on}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        toggleFav(kind, id);
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
      </svg>
    </button>
  );
}

export function FxCard({ kind, item, index = 0, onApply, dragPayload, onDragStart }) {
  const gem = false;
  const icon = 'plus';
  const ref = useRef(null);
  const [pics, setPics] = useState(null);
  const hover = useRef(false);
  const clickT = useRef(0);

  useEffect(() => {
    let live = true;
    Promise.all(demoFor(kind, item, index).map(loadImg)).then((p) => live && setPics(p));
    return () => {
      live = false;
    };
  }, [kind, item, index]);

  // Still frame at the item's most telling moment; animate while hovered.
  useEffect(() => {
    const c = ref.current;
    if (!c || !pics) return;
    const W = c.width;
    const H = c.height;
    const g = c.getContext('2d');
    let raf = 0;
    let t0 = 0;
    const still = () => paintItem(g, kind, item, W, H, kind === 'effect' ? (item.thumbT ?? 1.5) : 1.2, { p: item.thumbP ?? 0.45, imgs: pics, dur: 4, thumb: true });
    const loop = (now) => {
      if (!hover.current) return still();
      t0 ||= now;
      const t = (now - t0) / 1000;
      const cyc = (t % 2.4) / 1.6;
      paintItem(g, kind, item, W, H, kind === 'title' ? t % 4 : t, { p: Math.min(1, cyc), imgs: pics, dur: 4, thumb: true });
      raf = requestAnimationFrame(loop);
    };
    // Large libraries: paint each still only once its card scrolls into view.
    let io = null;
    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver((ents) => {
        if (ents.some((x) => x.isIntersecting)) {
          io.disconnect();
          if (!hover.current) still();
        }
      });
      io.observe(c);
    } else still();
    const el = c.parentElement;
    const on = () => {
      hover.current = true;
      t0 = 0;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    };
    const off = () => {
      hover.current = false;
    };
    el.addEventListener('pointerenter', on);
    el.addEventListener('pointerleave', off);
    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
      el.removeEventListener('pointerenter', on);
      el.removeEventListener('pointerleave', off);
    };
  }, [pics, kind, item]);

  const openPreview = () => setUI({ modal: { type: 'fxpreview', kind, id: item.id } });
  return (
    <div className="fxc" title={`${item.name} — double-click to preview`}>
      <div
        className="fxc__thumb"
        draggable
        onDragStart={(e) => (bumpUse(kind, item.id), onDragStart?.(e, dragPayload))}
        onClick={() => {
          // single click selects nothing; double-click opens the preview
          clearTimeout(clickT.current);
        }}
        onDoubleClick={openPreview}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && openPreview()}
        aria-label={`Preview ${item.name}`}
      >
        <canvas ref={ref} width={240} height={136} />
        <PlanTag tier={item.tier || 1} />
        {gem && <Gem />}
        <FavStar kind={kind} id={item.id} name={item.name} />
        <button
          className="fxc__act"
          onClick={(e) => {
            e.stopPropagation();
            bumpUse(kind, item.id);
            onApply?.();
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          title={kind === 'title' ? 'Add to the timeline' : 'Apply to the selected clip'}
          aria-label={`Apply ${item.name}`}
        >
          {icon === 'plus' ? (
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M8 3.5v9M3.5 8h9" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 2.5v8M4.8 7.5 8 10.7l3.2-3.2M3.5 13.5h9" />
            </svg>
          )}
        </button>
      </div>
      <span className="fxc__name">{shorten(item.name)}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Preview window (double-click)                                       */
/* ------------------------------------------------------------------ */
function useLoop(canvasRef, draw, deps) {
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const g = c.getContext('2d');
    let raf = 0;
    let t0 = 0;
    const tick = (now) => {
      t0 ||= now;
      draw(g, c.width, c.height, (now - t0) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export function FxPreviewModal({ modal }) {
  const close = () => setUI({ modal: null });
  const sel = useUI((u) => u.selectedId);
  const kind = modal.kind;
  const item = kind === 'effect' ? effectById(modal.id) : kind === 'transition' ? transitionById(modal.id) : TITLE_TEMPLATES.find((x) => x.id === modal.id);
  const [pics, setPics] = useState(null);
  const [amount, setAmount] = useState(1);
  const [dur, setDur] = useState(item?.dur || 1.2);
  const [edge, setEdge] = useState('in');
  const [playing, setPlaying] = useState(true);
  const ref = useRef(null);
  const frozen = useRef(0);
  const index = kind === 'transition' ? Math.max(0, ['slide3d', 'revelation', 'lightning', 'tropical'].indexOf(item?.id)) : 0;

  useEffect(() => {
    if (!item) return;
    Promise.all(demoFor(kind, item, index).map(loadImg)).then(setPics);
  }, [item, kind, index]);

  useLoop(
    ref,
    (g, W, H, tt) => {
      if (!pics) return;
      const t = playing ? (frozen.current = tt) : frozen.current;
      if (kind === 'effect') {
        const F = frameOf(pics[0], W, H, 'pv:e');
        g.save();
        g.drawImage(F, 0, 0);
        g.globalAlpha = amount;
        FX_COMPOSERS[item.compose]?.(g, F, W, H, t % 8);
        g.restore();
      } else {
        // hold A · transition · hold B
        const cyc = 0.7 + dur + 0.9;
        const k = t % cyc;
        const p = Math.min(1, Math.max(0, (k - 0.7) / dur));
        paintItem(g, 'transition', item, W, H, t, { p, imgs: pics });
      }
    },
    [pics, amount, dur, playing, kind, item],
  );

  if (!item) return null;
  const selClip = getProject().clips.find((c) => c.id === sel);
  const canApply = selClip && selClip.kind !== 'audio' && selClip.kind !== 'text';
  return (
    <div className="modal-scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal fxpv" role="dialog" aria-modal="true" aria-label={`${item.name} preview`}>
        <button className="modal__x" onClick={close} aria-label="Close">
          ×
        </button>
        <h2 className="fxpv__title">{item.name}</h2>
        <p className="fxpv__sub">{kind === 'effect' ? 'Effect preview — rendered live from the demo shot.' : `Transition preview — ${item.sfx ? 'includes a sound effect, ' : ''}rendered live between two demo shots.`}</p>
        <div className="fxpv__stage">
          <canvas ref={ref} width={960} height={540} />
          <button className="fxpv__play" onClick={() => setPlaying((v) => !v)} aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? '❚❚' : '▶'}
          </button>
        </div>
        <div className="fxpv__controls">
          {kind === 'effect' ? (
            <label className="fxpv__field">
              <span>Strength</span>
              <input type="range" min="0" max="1" step="0.01" value={amount} onChange={(e) => setAmount(+e.target.value)} />
              <em>{Math.round(amount * 100)}%</em>
            </label>
          ) : (
            <>
              <label className="fxpv__field">
                <span>Duration</span>
                <input type="range" min="0.3" max="3" step="0.1" value={dur} onChange={(e) => setDur(+e.target.value)} />
                <em>{dur.toFixed(1)}s</em>
              </label>
              <div className="seg fxpv__seg">
                <button className={edge === 'in' ? 'is-active' : ''} onClick={() => setEdge('in')}>
                  Clip start
                </button>
                <button className={edge === 'out' ? 'is-active' : ''} onClick={() => setEdge('out')}>
                  Clip end
                </button>
              </div>
            </>
          )}
        </div>
        <div className="fxpv__foot">
          <span className="fxpv__hint">{canApply ? `Applies to “${selClip.name || 'selected clip'}”.` : 'Select a video or image clip on the timeline, or drag the card onto a clip.'}</span>
          <button className="btn btn--ghost" onClick={close}>
            Close
          </button>
          <button
            className="btn btn--primary"
            disabled={!canApply}
            onClick={() => {
              if (kind === 'effect') {
                applyEffect(sel, item.id);
                setClip(sel, (c) => {
                  const fx = c.effects.find((e) => e.type === item.id);
                  if (fx) fx.amount = amount;
                });
              } else applyTransition(sel, item.id, edge, dur);
              close();
            }}
          >
            Add to timeline
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Title preview + editor (double-click a title card)                   */
/* ------------------------------------------------------------------ */
export function TitlePreviewModal({ modal }) {
  const close = () => setUI({ modal: null });
  const tpl = TITLE_TEMPLATES.find((x) => x.id === modal.id) || TITLE_TEMPLATES[0];
  const [text, setText] = useState(() => structuredClone(tpl.text));
  const [dur, setDur] = useState(4);
  const [pic, setPic] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    loadImg(tpl.demo || FX_DEMO[0]).then(setPic);
  }, []);
  useLoop(ref, (g, W, H, t) => paintItem(g, 'title', tpl, W, H, t % (dur + 0.6), { imgs: [pic], text, dur }), [pic, text, dur]);
  const set = (k, v) => setText((x) => ({ ...x, [k]: v }));
  return (
    <div className="modal-scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal fxpv fxpv--title" role="dialog" aria-modal="true" aria-label={`${tpl.name} preview`}>
        <button className="modal__x" onClick={close} aria-label="Close">
          ×
        </button>
        <h2 className="fxpv__title">{tpl.name}</h2>
        <div className="fxpv__cols">
          <div className="fxpv__stage">
            <canvas ref={ref} width={960} height={540} />
          </div>
          <div className="fxpv__form">
            <label className="fxpv__row fxpv__row--col">
              <span>Text</span>
              <textarea rows={2} value={text.content} onChange={(e) => set('content', e.target.value)} />
            </label>
            <div className="fxpv__row">
              <span>Font</span>
              <select value={text.font} onChange={(e) => set('font', e.target.value)}>
                {FONTS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <select value={text.weight} onChange={(e) => set('weight', +e.target.value)} aria-label="Weight">
                {[300, 400, 500, 600, 700, 800].map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>
            <label className="fxpv__row">
              <span>Size</span>
              <input type="range" min="24" max="220" value={text.size} onChange={(e) => set('size', +e.target.value)} />
              <em>{text.size}</em>
            </label>
            <div className="fxpv__row">
              <span>Color</span>
              <input type="color" value={text.color} onChange={(e) => set('color', e.target.value)} />
              <span>Outline</span>
              <input type="color" value={text.stroke || '#000000'} onChange={(e) => set('stroke', e.target.value)} />
              <button className={`fxpv__chip ${text.stroke ? 'is-on' : ''}`} onClick={() => set('stroke', text.stroke ? null : '#000000')}>
                {text.stroke ? 'On' : 'Off'}
              </button>
            </div>
            <label className="fxpv__row">
              <span>Position X</span>
              <input type="range" min="0" max="1" step="0.01" value={text.x} onChange={(e) => set('x', +e.target.value)} />
              <em>{Math.round(text.x * 100)}%</em>
            </label>
            <label className="fxpv__row">
              <span>Position Y</span>
              <input type="range" min="0" max="1" step="0.01" value={text.y} onChange={(e) => set('y', +e.target.value)} />
              <em>{Math.round(text.y * 100)}%</em>
            </label>
            <div className="fxpv__row">
              <span>Align</span>
              <div className="seg">
                {['left', 'center', 'right'].map((a) => (
                  <button key={a} className={text.align === a ? 'is-active' : ''} onClick={() => set('align', a)}>
                    {a[0].toUpperCase() + a.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div className="fxpv__row">
              <span>Style</span>
              <button className={`fxpv__chip ${text.upper ? 'is-on' : ''}`} onClick={() => set('upper', !text.upper)}>
                AA
              </button>
              <button className={`fxpv__chip ${text.italic ? 'is-on' : ''}`} onClick={() => set('italic', !text.italic)}>
                <i>I</i>
              </button>
              <button className={`fxpv__chip ${text.shadow ? 'is-on' : ''}`} onClick={() => set('shadow', !text.shadow)}>
                Shadow
              </button>
              <button className={`fxpv__chip ${text.bg ? 'is-on' : ''}`} onClick={() => set('bg', text.bg ? null : 'rgba(5,6,26,0.62)')}>
                Box
              </button>
            </div>
            <label className="fxpv__row">
              <span>Animation</span>
              <select value={text.animation} onChange={(e) => set('animation', e.target.value)}>
                {TITLE_ANIMATIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="fxpv__row">
              <span>Duration</span>
              <input type="range" min="1" max="15" step="0.5" value={dur} onChange={(e) => setDur(+e.target.value)} />
              <em>{dur.toFixed(1)}s</em>
            </label>
          </div>
        </div>
        <div className="fxpv__foot">
          <span className="fxpv__hint">Everything stays editable later in the Inspector.</span>
          <button className="btn btn--ghost" onClick={close}>
            Close
          </button>
          <button
            className="btn btn--primary"
            onClick={() => {
              const id = addTitle(tpl.id);
              if (id)
                setClip(id, (c) => {
                  c.text = structuredClone(text);
                  c.out = (c.in || 0) + dur;
                });
              if (id) select(id);
              close();
            }}
          >
            Add to timeline
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Split-screen templates                                              */
/* ------------------------------------------------------------------ */
const SPLIT_PICS = ['/stock/people-friends.jpg', '/stock/lake-shore.jpg', '/stock/people-street.jpg', '/stock/golden-cliff.jpg', '/stock/people-smile.jpg', '/stock/forest-river.jpg', '/stock/people-smile.jpg', '/stock/classic-car.jpg', '/stock/people-fashion.jpg'];

/** Draw a split template filled with pictures (same geometry as the engine). */
export function drawSplit(ctx, tpl, pics, W, H, t = 0) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  // Slideshow presets loop over a 6 s demo (1 photo: 5 s; multi-photo slideshows: 2 s per photo).
  const n = tpl.slots.length;
  const loop = tpl.anim ? (tpl.anim.seq ? Math.max(6, n * 2) : n === 1 ? 5 : 6) : 0;
  const lt = loop ? t % loop : 0;
  tpl.slots.forEach((slot, i) => {
    const img = pics[i % pics.length];
    if (!img) return;
    const b = polyBox(slot);
    const cx = (b.x + b.w / 2) * W;
    const cy = (b.y + b.h / 2) * H;
    const m = tpl.anim ? slotMotion(tpl, i, lt, loop) : null;
    const path = () => {
      ctx.beginPath();
      slot.forEach(([x, y], k) => (k ? ctx.lineTo(x * W, y * H) : ctx.moveTo(x * W, y * H)));
      ctx.closePath();
    };
    ctx.save();
    const move = () => {
      ctx.translate(cx + m.x * W, cy + m.y * H);
      ctx.rotate((m.rotation * Math.PI) / 180);
      ctx.scale(m.scale, m.scale);
      ctx.translate(-cx, -cy);
    };
    if (m) ctx.globalAlpha = Math.max(0, Math.min(1, m.opacity));
    if (m && !tpl.anim.inside) move();
    path();
    ctx.clip();
    if (m && tpl.anim.inside) move();
    const z = tpl.anim ? 1 : 1 + 0.04 * Math.sin(t * 0.8 + i);
    drawCover(ctx, img, b.x * W, b.y * H, b.w * W, b.h * H, { zoom: z });
    ctx.restore();
  });
}

/** Template card: the reference's slate thumbnail with numbered frames and a + button. */
export function SplitCard({ tpl, onApply, onDragStart }) {
  const [hover, setHover] = useState(false);
  const [pics, setPics] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    if (!hover || pics) return;
    Promise.all(SPLIT_PICS.map(loadImg)).then(setPics);
  }, [hover, pics]);
  useEffect(() => {
    if (!hover || !pics || !ref.current) return;
    const c = ref.current;
    if (!tpl.anim) return void drawSplit(c.getContext('2d'), tpl, pics, c.width, c.height);
    // slideshow presets play their motion while hovered
    let raf = 0;
    let t0 = 0;
    const tick = (now) => {
      t0 ||= now;
      drawSplit(c.getContext('2d'), tpl, pics, c.width, c.height, (now - t0) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hover, pics, tpl]);
  const open = () => setUI({ modal: { type: 'fxpreview', kind: 'split', id: tpl.id } });
  return (
    <div className="fxc spc" title={`${tpl.name} — ${tpl.slots.length} frames · double-click to preview`}>
      <div
        className="fxc__thumb spc__thumb"
        draggable
        onDragStart={(e) => (bumpUse('split', tpl.id), onDragStart?.(e, { type: 'split', id: tpl.id }))}
        onDoubleClick={open}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && open()}
        aria-label={`Preview ${tpl.name}`}
      >
        <FavStar kind="split" id={tpl.id} name={tpl.name} />
        <PlanTag tier={tpl.tier || 1} />
        <svg viewBox="0 0 160 90" preserveAspectRatio="none" aria-hidden="true">
          {tpl.slots.map((slot, i) => (
            <polygon key={i} points={slot.map(([x, y]) => `${x * 160},${y * 90}`).join(' ')} />
          ))}
          {tpl.slots.map((slot, i) => {
            const [lx, ly] = polyLabel(slot);
            return (
              <text key={`t${i}`} x={lx * 160} y={ly * 90}>
                {i + 1}
              </text>
            );
          })}
        </svg>
        {hover && pics && <canvas ref={ref} width={320} height={180} className="spc__live" />}
        <button
          className="fxc__act"
          onClick={(e) => {
            e.stopPropagation();
            bumpUse('split', tpl.id);
            onApply?.();
          }}
          onDoubleClick={(e) => e.stopPropagation()}
          title="Apply to the clips at the playhead"
          aria-label={`Apply ${tpl.name}`}
        >
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M8 3.5v9M3.5 8h9" />
          </svg>
        </button>
      </div>
      <span className="fxc__name">{tpl.name}</span>
    </div>
  );
}

export function SplitPreviewModal({ modal }) {
  const close = () => setUI({ modal: null });
  const tpl = splitById(modal.id);
  const [pics, setPics] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    Promise.all(SPLIT_PICS.map(loadImg)).then(setPics);
  }, []);
  useLoop(ref, (g, W, H, t) => pics && tpl && drawSplit(g, tpl, pics, W, H, t), [pics, tpl]);
  if (!tpl) return null;
  return (
    <div className="modal-scrim" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal fxpv" role="dialog" aria-modal="true" aria-label={`${tpl.name} preview`}>
        <button className="modal__x" onClick={close} aria-label="Close">
          ×
        </button>
        <h2 className="fxpv__title">{tpl.name}</h2>
        <p className="fxpv__sub">{tpl.anim ? `${tpl.slots.length === 1 ? 'Photo motion' : `${tpl.slots.length}-photo slideshow`} — adds a clip at the playhead; pick a photo or video for each frame in the Inspector, then set its length and Motion speed.` : `${tpl.slots.length} numbered frames. Adds a Split Screen clip at the playhead — then pick a video or image for each frame in the Inspector.`}</p>
        <div className="fxpv__stage">
          <canvas ref={ref} width={960} height={540} />
        </div>
        <div className="fxpv__foot">
          <span className="fxpv__hint">Your existing clips aren’t changed. Drag the template onto the timeline to place it anywhere.</span>
          <button className="btn btn--ghost" onClick={close}>
            Close
          </button>
          <button
            className="btn btn--primary"
            onClick={() => {
              addSplitClip(tpl.id);
              close();
            }}
          >
            Add to timeline
          </button>
        </div>
      </div>
    </div>
  );
}
