/*
 * FLARE 1.0 — "Choose an Editing Style" (built to match the reference design 1:1).
 * Each card selects its FLARE 1.0 editing style; ▶ plays a live preview of that
 * style's motion graphics, drawn by the same renderer the edit/export uses.
 */
import { useEffect, useRef, useState } from 'react';
import { drawMograph } from '../engine/motion.js';
import { DIRECTION } from '../ai/shorts/director.js';
import { AI_ENGINES } from '../ai/shorts/tiers.js';

export const F1_CARDS = [
  { id: 'motion-grid', name: 'Motion Grid', desc: 'Dynamic grids, animated text, and modern motion.', border: 'rgb(150,96,52)', accent: '#fbb972', glow: 'rgba(255,140,40,0.55)', ink: '#2a1405' },
  {
    id: 'cinematic-glass',
    name: 'Cinematic Glass',
    desc: 'Glass overlays, depth, and cinematic transitions.',
    border: 'rgb(112,128,131)',
    accent: '#7fdde3',
    glow: 'rgba(80,210,220,0.45)',
    ink: '#06262a',
    // Live card: the provided background image (used unmodified) with real text on top.
    live: { bg: '/f1/cinematic-glass-bg.webp', position: '60% 50%', title: ['Cinematic', 'Glass'], rule: '#2fd3df', icon: 'layers' },
  },
  { id: 'bright-glow', name: 'Bright Glow', desc: 'Bold captions, vibrant glow, and high-energy edits.', border: 'rgb(233,229,242)', accent: '#9a86ff', glow: 'rgba(170,150,255,0.6)', ink: '#ffffff' },
  { id: 'minimal', name: 'Pure Minimal', desc: 'Clean captions, calm motion, and timeless style.', border: 'rgb(120,122,138)', accent: '#f2f2f5', glow: 'rgba(255,255,255,0.35)', ink: '#111114' },
  { id: 'lightning', name: 'Lightning Kinetic', desc: 'Fast cuts, kinetic text, and high-impact motion.', border: 'rgb(70,60,105)', accent: '#b07cff', glow: 'rgba(150,90,255,0.6)', ink: '#ffffff' },
];

/** Live motion preview over a card (real FLARE 1.0 motion graphics, looping). */
function Preview({ id, img }) {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return undefined;
    const rect = c.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(2, Math.round(rect.width * dpr));
    const H = Math.max(2, Math.round(rect.height * dpr));
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    // the card art acts as the "picture" for refracting graphics (glass panes)
    const frame = document.createElement('canvas');
    frame.width = W;
    frame.height = H;
    if (img?.complete) frame.getContext('2d').drawImage(img, 0, 0, W, H);
    const specs = (DIRECTION[id]?.ambient || []).slice(0, 2).map((a) => a.spec);
    // a beat every 0.5 s so beat-reactive graphics show their pulse
    const beats = Array.from({ length: 20 }, (_, k) => k * 0.5);
    const t0 = performance.now();
    let raf;
    const loop = (now) => {
      const t = ((now - t0) / 1000) % 6;
      ctx.clearRect(0, 0, W, H);
      for (const sp of specs) {
        ctx.save();
        ctx.globalCompositeOperation = sp.blend === 'lighter' ? 'lighter' : sp.blend === 'screen' ? 'screen' : 'source-over';
        drawMograph(ctx, { ...sp, beats }, t, 60, W, H, frame);
        ctx.restore();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [id, img]);
  return <canvas ref={ref} className="f1c__fx" aria-hidden="true" />;
}

const ICONS = {
  layers: (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M24 7 6 16l18 9 18-9-18-9z" />
      <path d="m6 24 18 9 18-9" />
      <path d="m6 32 18 9 18-9" />
    </svg>
  ),
};

/** Live card face (real text) laid out exactly like the reference cards. */
function LiveFace({ card }) {
  const L = card.live;
  return (
    <div className="f1c__face" aria-hidden="true">
      <span className="f1c__icon" style={{ color: '#d6f6f8' }}>
        {ICONS[L.icon]}
      </span>
      <span className="f1c__name">
        <b>{L.title[0]}</b>
        <b>{L.title[1]}</b>
      </span>
      <i className="f1c__rule" style={{ background: L.rule, boxShadow: `0 0 1.6cqw ${L.rule}` }} />
      <p className="f1c__desc">{card.desc}</p>
    </div>
  );
}

function Card({ card, selected, locked, lockTier, onSelect, onUnlock }) {
  const [playing, setPlaying] = useState(false);
  const imgRef = useRef(null);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${card.name} — ${card.desc}${locked ? ` (needs FLARE 1.0 ${AI_ENGINES[lockTier]?.badge})` : ''}`}
      className={`f1c__card ${selected ? 'is-selected' : ''} ${locked ? 'is-locked' : ''}`}
      style={{ '--bd': card.border, '--ac': card.accent, '--gl': card.glow, '--ink': card.ink }}
      onClick={() => (locked ? onUnlock() : onSelect())}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          locked ? onUnlock() : onSelect();
        }
      }}
    >
      {card.live ? (
        <>
          <img ref={imgRef} className="f1c__art" src={card.live.bg} alt="" draggable={false} style={{ objectPosition: card.live.position }} />
          <LiveFace card={card} />
        </>
      ) : (
        <img ref={imgRef} className="f1c__art" src={`/f1/${card.id}.webp`} alt="" draggable={false} />
      )}
      {playing && <Preview id={card.id} img={imgRef.current} />}
      <button
        type="button"
        className={`f1c__play ${playing ? 'is-playing' : ''} ${card.live ? 'f1c__play--live' : ''}`}
        aria-label={playing ? `Stop ${card.name} preview` : `Preview ${card.name} motion`}
        title={playing ? 'Stop preview' : 'Preview this style’s motion'}
        onClick={(e) => {
          e.stopPropagation();
          setPlaying((p) => !p);
        }}
      >
        {playing ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="7" y="6" width="3.4" height="12" rx="1" fill="#fff" />
            <rect x="13.6" y="6" width="3.4" height="12" rx="1" fill="#fff" />
          </svg>
        ) : card.live ? (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 6.8v10.4c0 .6.7 1 1.2.6l7.6-5.2c.4-.3.4-.9 0-1.2l-7.6-5.2c-.5-.3-1.2 0-1.2.6z" fill="#fff" />
          </svg>
        ) : null}
      </button>
      {selected && (
        <span className="f1c__check" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M6.5 12.5l3.6 3.6 7.4-8" fill="none" stroke="var(--ink)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      )}
      {locked && <span className="f1c__lock">🔒 {AI_ENGINES[lockTier]?.badge}</span>}
    </div>
  );
}

export default function StyleChooser({ T, selected, onSelect, onUnlock, styles }) {
  return (
    <section className="f1c" aria-label="Choose an editing style">
      <div className="f1c__bg" aria-hidden="true">
        <svg viewBox="0 0 1672 941" preserveAspectRatio="none">
          <defs>
            <linearGradient id="f1c-arcL" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#8d8aa6" stopOpacity="0.5" />
              <stop offset="1" stopColor="#8d8aa6" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="f1c-arcR" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#c9c2ff" stopOpacity="0" />
              <stop offset="0.6" stopColor="#d8d2ff" stopOpacity="0.75" />
              <stop offset="1" stopColor="#ffffff" stopOpacity="0.9" />
            </linearGradient>
            <filter id="f1c-soft">
              <feGaussianBlur stdDeviation="6" />
            </filter>
          </defs>
          <path d="M0 120 C 120 70, 230 30, 300 0" fill="none" stroke="url(#f1c-arcL)" strokeWidth="26" filter="url(#f1c-soft)" opacity="0.6" />
          <path d="M1380 214 C 1500 160, 1600 90, 1672 30" fill="none" stroke="url(#f1c-arcR)" strokeWidth="18" filter="url(#f1c-soft)" opacity="0.55" />
          <path d="M1400 230 C 1520 170, 1610 100, 1672 40" fill="none" stroke="url(#f1c-arcR)" strokeWidth="3" opacity="0.9" />
        </svg>
      </div>
      <div className="f1c__badge">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.5c.5 4.6 2.9 7 7.5 7.5-4.6.5-7 2.9-7.5 7.5-.5-4.6-2.9-7-7.5-7.5 4.6-.5 7-2.9 7.5-7.5z" fill="currentColor" />
        </svg>
        FLARE 1.0
      </div>
      <h2 className="f1c__title">Choose an Editing Style</h2>
      <p className="f1c__sub">AI-powered cinematic video editing with motion graphics, captions, and dynamic effects.</p>
      <div className="f1c__row">
        {F1_CARDS.map((card) => {
          const st = styles.find((s) => s.id === card.id);
          const locked = st ? st.tier > T : false;
          return <Card key={card.id} card={card} selected={selected === card.id} locked={locked} lockTier={st?.tier} onSelect={() => onSelect(card.id)} onUnlock={() => onUnlock(st?.tier)} />;
        })}
      </div>
    </section>
  );
}
