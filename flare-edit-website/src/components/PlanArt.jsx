import { useId } from 'react';

/**
 * Abstract "silk" artwork for a pricing plan card — layered, glossy flowing ribbons drawn as SVG,
 * so it is razor-sharp at any size and weighs nothing. Each plan has its own palette and shape.
 *   free (FLARE EDIT plan) → deep blue / cyan · plus → indigo / periwinkle · pro → violet / lavender · ultra → red + purple
 */
const PALETTES = {
  free: { bg: ['#050a1f', '#0b1640'], ribbons: [['#0d2a8a', '#2f6bff', '#7fe3ff'], ['#0a1f66', '#3d7bff', '#b8f1ff'], ['#081a52', '#1f56e0', '#5be0ff']] },
  plus: { bg: ['#07081f', '#141444'], ribbons: [['#1d1f7a', '#4b5bff', '#b9c4ff'], ['#191a66', '#6a6bff', '#d6dcff'], ['#120f52', '#3d4bea', '#9aa8ff']] },
  pro: { bg: ['#0c0620', '#1d0d44'], ribbons: [['#3a1592', '#7b4dff', '#e2d2ff'], ['#2a0f74', '#9a6bff', '#f1e6ff'], ['#24105e', '#6a3df0', '#c8b0ff']] },
  ultra: { bg: ['#12040c', '#2a0a26'], ribbons: [['#6e0f2a', '#ff3b4d', '#ffc2c8'], ['#3d1492', '#a04dff', '#f0d6ff'], ['#7a0f3a', '#ff4f7a', '#ffd0e0']] },
};
const SHAPES = {
  free: [[0.62, 0.5, 0.9, 0.0], [0.42, 0.35, 1.2, 1.4], [0.8, 0.28, 0.8, 2.6]],
  plus: [[0.55, 0.42, 1.1, 0.7], [0.36, 0.3, 0.9, 2.2], [0.78, 0.34, 1.3, 3.3]],
  pro: [[0.5, 0.46, 0.8, 1.1], [0.7, 0.32, 1.25, 0.2], [0.32, 0.26, 1.0, 2.9]],
  ultra: [[0.6, 0.52, 1.0, 0.4], [0.4, 0.36, 1.15, 1.9], [0.78, 0.3, 0.85, 3.0]],
};

/** A ribbon between two flowing curves (one silk fold). */
function ribbon(y0, amp, freq, phase, W = 400, H = 220) {
  const top = [];
  const bot = [];
  const n = 24;
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * (W + 80) - 40;
    const k = i / n;
    const wave = Math.sin(k * Math.PI * 2 * freq + phase) * amp * H * 0.45 + Math.sin(k * Math.PI * 5 + phase * 1.7) * H * 0.04;
    const thick = H * (0.1 + 0.16 * (0.5 + 0.5 * Math.sin(k * Math.PI * 2 + phase * 2)));
    top.push([x, y0 * H + wave - thick / 2]);
    bot.push([x, y0 * H + wave + thick / 2 + Math.sin(k * Math.PI * 3 + phase) * H * 0.05]);
  }
  const line = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const d = `${line(top)} ${bot
    .reverse()
    .map(([x, y]) => `L${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ')} Z`;
  return { d, crest: line(top.slice()) };
}

export default function PlanArt({ plan: planIn = 'free', className = '' }) {
  const plan = planIn === 'lionz' ? 'free' : planIn;
  const uid = useId().replace(/:/g, '');
  const pal = PALETTES[plan] || PALETTES.free;
  const shapes = SHAPES[plan] || SHAPES.free;
  return (
    <svg className={`plan-art ${className}`} viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={pal.bg[1]} />
          <stop offset="1" stopColor={pal.bg[0]} />
        </linearGradient>
        {pal.ribbons.map((c, i) => (
          <linearGradient key={i} id={`${uid}r${i}`} x1="0" y1="0" x2="1" y2={i % 2 ? 0.6 : 0.2}>
            <stop offset="0" stopColor={c[0]} stopOpacity="0.95" />
            <stop offset="0.42" stopColor={c[1]} />
            <stop offset="0.6" stopColor={c[2]} />
            <stop offset="0.78" stopColor={c[1]} />
            <stop offset="1" stopColor={c[0]} stopOpacity="0.9" />
          </linearGradient>
        ))}
        <linearGradient id={`${uid}shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${uid}fade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.45" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.85" />
        </linearGradient>
        <filter id={`${uid}soft`} x="-10%" y="-30%" width="120%" height="160%">
          <feGaussianBlur stdDeviation="1.4" />
        </filter>
        <filter id={`${uid}glow`} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
      </defs>
      <rect width="400" height="220" fill={`url(#${uid}bg)`} />
      {/* deep glow behind the silk */}
      <ellipse cx="230" cy="90" rx="170" ry="70" fill={pal.ribbons[0][1]} opacity="0.35" filter={`url(#${uid}glow)`} />
      {shapes.map(([y0, amp, freq, phase], i) => {
        const r = ribbon(y0 - 0.08, amp, freq, phase);
        return (
          <g key={i} opacity={i === 0 ? 1 : 0.88}>
            <path d={r.d} fill={`url(#${uid}r${i})`} filter={`url(#${uid}soft)`} />
            <path d={r.crest} fill="none" stroke={`url(#${uid}shine)`} strokeWidth="1.6" opacity="0.9" />
          </g>
        );
      })}
      {/* fine silk sheen lines */}
      {[0, 1, 2, 3, 4].map((i) => {
        const r = ribbon(0.38 + i * 0.03, 0.42, 1.05, 0.8 + i * 0.12);
        return <path key={`l${i}`} d={r.crest} fill="none" stroke="#fff" strokeOpacity={0.08 + i * 0.02} strokeWidth="0.8" />;
      })}
      <rect width="400" height="220" fill={`url(#${uid}fade)`} />
    </svg>
  );
}
