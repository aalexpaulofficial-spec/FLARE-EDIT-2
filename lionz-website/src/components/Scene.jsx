import { useId } from 'react';
import { svgId } from '../lib/color.js';

/** Cinematic palettes used across thumbnails and previews: [sky top, mid, horizon]. */
export const PAL = {
  blue: ['#060A2A', '#2F5BFF', '#9FB6FF'],
  violet: ['#0B0830', '#7B4DFF', '#E58BE0'],
  pink: ['#1A0A30', '#C44BD8', '#FFB38A'],
  teal: ['#031028', '#2F6BFF', '#7FE0FF'],
  drone: ['#0B1A4A', '#2F5BFF', '#9FB6FF'],
  aurora: ['#120A3A', '#7B4DFF', '#E58BE0'],
  city: ['#05081F', '#1C2FA8', '#E255C8'],
  portrait: ['#2A0A30', '#C44BD8', '#FFB38A'],
  sunset: ['#1A0F40', '#E255C8', '#FFC59E'],
  ocean: ['#031028', '#2F6BFF', '#7FE0FF'],
};

/** Night sky + glowing sun + layered mountains, as an SVG <g> placed at (x, y). */
export function SceneG({ x = 0, y = 0, w, h, pal, rx = 0, stars = 28, sunX = 0.55 }) {
  const u = svgId(useId());
  const mh = h * 0.42;
  return (
    <g transform={`translate(${x} ${y})`}>
      <defs>
        <linearGradient id={`${u}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={pal[0]} />
          <stop offset="0.55" stopColor={pal[1]} />
          <stop offset="1" stopColor={pal[2]} />
        </linearGradient>
        <radialGradient id={`${u}sun`}>
          <stop offset="0" stopColor="#FFF4E8" stopOpacity="0.95" />
          <stop offset="0.3" stopColor={pal[2]} stopOpacity="0.8" />
          <stop offset="1" stopColor={pal[2]} stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${u}clip`}>
          <rect width={w} height={h} rx={rx} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${u}clip)`}>
        <rect width={w} height={h} fill={`url(#${u}sky)`} />
        <circle cx={w * sunX} cy={h * 0.68} r={h * 0.3} fill={`url(#${u}sun)`} />
        {Array.from({ length: stars }, (_, i) => (
          <circle key={i} cx={(i * 67) % w} cy={(i * 29) % (h * 0.45)} r={0.5 + (i % 3) * 0.3} fill="#fff" fillOpacity={0.3 + (i % 5) / 10} />
        ))}
        <svg x="0" y={h - mh} width={w} height={mh} viewBox="0 0 100 40" preserveAspectRatio="none">
          <path d="M0 20 L14 9 L26 17 L40 4 L55 16 L68 8 L82 18 L100 10 V40 H0Z" fill="#1A0F40" fillOpacity="0.85" />
          <path d="M0 28 L18 18 L34 26 L52 15 L70 26 L86 19 L100 24 V40 H0Z" fill="#05061A" />
        </svg>
      </g>
    </g>
  );
}

/** Stand-alone responsive scene. */
export function Scene({ w, h, pal, rx = 0, className, sunX }) {
  return (
    <svg className={className} viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <SceneG w={w} h={h} pal={pal} rx={rx} sunX={sunX} />
    </svg>
  );
}

/** Audio waveform bars (shared by the editor timeline & feature previews). */
export function waveBars(w, h, seed, { step = 3, bar = 1.6 } = {}) {
  const out = [];
  for (let x = 2; x < w - 2; x += step) {
    const a = Math.abs(Math.sin(x * 0.045 + seed) * 0.55 + Math.sin(x * 0.19 + seed * 2) * 0.3 + Math.sin(x * 0.7 + seed) * 0.15);
    const bh = Math.max(1.5, a * h);
    out.push({ x, y: (h - bh) / 2, w: bar, h: bh });
  }
  return out;
}
