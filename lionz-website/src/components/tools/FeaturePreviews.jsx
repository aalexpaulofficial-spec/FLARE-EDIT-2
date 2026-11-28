import { useId } from 'react';
import { SceneG, PAL } from '../Scene.jsx';
import { svgId } from '../../lib/color.js';

/* Every preview is authored on the Figma 348 × 190 canvas and scales as SVG. */
const PW = 348;
const PH = 190;

function Frame({ children, label }) {
  return (
    <svg className="fpv" viewBox={`0 0 ${PW} ${PH}`} preserveAspectRatio="xMidYMid slice" role="img" aria-label={label}>
      {children}
    </svg>
  );
}

const Grad = ({ id, stops, x2 = 1, y2 = 0 }) => (
  <linearGradient id={id} x1="0" y1="0" x2={x2} y2={y2}>
    {stops.map(([o, c, a = 1]) => (
      <stop key={o} offset={o} stopColor={c} stopOpacity={a} />
    ))}
  </linearGradient>
);

/* 1 — Video Editing: mini timeline with a sweeping playhead */
function VideoEditing() {
  const u = svgId(useId());
  const clips = [
    [14, 40, 118, ['#1C4FA8', '#2F6BFF'], 'Opening'],
    [136, 40, 112, ['#5B3BFF', '#8A6BFF'], 'Aurora'],
    [252, 40, 82, ['#A03BC8', '#E255C8'], ''],
    [60, 84, 150, ['#8A7BFF', '#C4B5FD'], 'T  Title'],
    [222, 84, 90, ['#3D6BFF', '#7B4DFF'], ''],
  ];
  const bars = [];
  for (let x = 4; x < 316; x += 3) {
    const h = Math.max(2, Math.abs(Math.sin(x * 0.08) * 0.6 + Math.sin(x * 0.31) * 0.4) * 20);
    bars.push([x, h]);
  }
  return (
    <Frame label="Timeline editing preview">
      <defs>
        <Grad id={`${u}bg`} stops={[[0, '#0A0F2E'], [1, '#120A30']]} y2={1} />
        <Grad id={`${u}ph`} stops={[[0, '#FF7FC8'], [1, '#FF7FC8', 0.2]]} x2={0} y2={1} />
        <Grad id={`${u}au`} stops={[[0, '#0E3A6B'], [1, '#1C4FA8']]} />
        {clips.map(([, , , g], i) => (
          <Grad key={i} id={`${u}c${i}`} stops={[[0, g[0]], [1, g[1]]]} />
        ))}
      </defs>
      <rect width={PW} height={PH} fill={`url(#${u}bg)`} />
      {Array.from({ length: 29 }, (_, i) => {
        const x = 8 + i * 12;
        const big = i % 5 === 0;
        return <rect key={i} x={x} y={16 + (big ? 0 : 4)} width="1" height={big ? 10 : 6} fill="#fff" fillOpacity={big ? 0.35 : 0.15} />;
      })}
      {[40, 84, 128].map((y) => (
        <rect key={y} x="10" y={y} width={PW - 20} height="36" rx="8" fill="#fff" fillOpacity="0.03" />
      ))}
      {clips.map(([x, y, w, , l], i) => (
        <g key={i}>
          <rect x={x} y={y + 3} width={w} height="30" rx="7" fill={`url(#${u}c${i})`} stroke="#fff" strokeOpacity="0.22" />
          {l && (
            <text x={x + 8} y={y + 21} className="fpv-label">
              {l}
            </text>
          )}
        </g>
      ))}
      <rect x="14" y="131" width="320" height="30" rx="7" fill={`url(#${u}au)`} stroke="#fff" strokeOpacity="0.18" />
      {bars.map(([x, h]) => (
        <rect key={x} x={14 + x} y={135 + (22 - h) / 2} width="1.6" height={h} rx="0.8" fill="#7FE0FF" />
      ))}
      <g className="fpv-sweep">
        <rect x="182" y="22" width="1.5" height={PH - 30} fill={`url(#${u}ph)`} className="fpv-glow-pink" />
        <path d="M177 16a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6l-6 6-6-6V16z" fill="#FF7FC8" />
      </g>
    </Frame>
  );
}

/* 2 — Effects & Filters: before / after comparison */
function EffectsFilters() {
  const u = svgId(useId());
  const half = PW / 2;
  return (
    <Frame label="Before and after effects preview">
      <defs>
        <clipPath id={`${u}l`}>
          <rect width={half} height={PH} className="fpv-compare-clip" />
        </clipPath>
        <filter id={`${u}gray`}>
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <Grad id={`${u}fx`} stops={[[0, '#FF7FC8', 0.25], [1, '#7B4DFF', 0.15]]} y2={1} />
      </defs>
      <SceneG w={PW} h={PH} pal={PAL.violet} />
      <rect width={PW} height={PH} fill={`url(#${u}fx)`} style={{ mixBlendMode: 'screen' }} />
      <g clipPath={`url(#${u}l)`}>
        <g filter={`url(#${u}gray)`}>
          <SceneG w={PW} h={PH} pal={PAL.violet} />
        </g>
        <rect width={PW} height={PH} fill="#000" fillOpacity="0.25" />
      </g>
      <g className="fpv-compare">
        <rect x={half - 1} y="0" width="2" height={PH} fill="#fff" fillOpacity="0.95" className="fpv-glow-white" />
        <circle cx={half} cy={PH / 2} r="14" fill="#fff" />
        <path d={`M${half - 2} ${PH / 2 - 4}l-3.5 4 3.5 4M${half + 2} ${PH / 2 - 4}l3.5 4-3.5 4`} stroke="#1A1A2E" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <rect x="12" y="12" width="52" height="17" rx="8.5" fill="#000" fillOpacity="0.45" />
      <text x="38" y="23.5" textAnchor="middle" className="fpv-pill">
        BEFORE
      </text>
      <rect x={PW - 62} y="12" width="48" height="17" rx="8.5" fill="#000" fillOpacity="0.45" />
      <text x={PW - 38} y="23.5" textAnchor="middle" className="fpv-pill">
        AFTER
      </text>
    </Frame>
  );
}

/* 3 — Transitions: diagonal cinematic wipe */
function Transitions() {
  const u = svgId(useId());
  return (
    <Frame label="Cinematic wipe transition preview">
      <defs>
        <clipPath id={`${u}w`}>
          <polygon points={`172,0 ${PW},0 ${PW},${PH} 125,${PH}`} />
        </clipPath>
        <filter id={`${u}b4`} x="-50%" width="200%">
          <feGaussianBlur stdDeviation="2" />
        </filter>
        <filter id={`${u}b18`} x="-100%" width="300%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
      </defs>
      <SceneG w={PW} h={PH} pal={PAL.blue} />
      <g clipPath={`url(#${u}w)`}>
        <SceneG w={PW} h={PH} pal={PAL.pink} />
      </g>
      <g className="fpv-wipe">
        <line x1="172" y1="-10" x2="125" y2={PH + 10} stroke="#C4B5FD" strokeOpacity="0.55" strokeWidth="30" filter={`url(#${u}b18)`} />
        <line x1="172" y1="-10" x2="125" y2={PH + 10} stroke="#fff" strokeWidth="4" filter={`url(#${u}b4)`} />
      </g>
      <g transform={`translate(${(PW - 172) / 2} ${PH - 36})`}>
        <rect width="172" height="25" rx="12.5" fill="#0A0C1A" fillOpacity="0.72" stroke="#fff" strokeOpacity="0.18" />
        <path d="M11 18 C 22 18, 32 7, 43 7" stroke="#C4B5FD" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <circle cx="11" cy="18" r="1.8" fill="#fff" />
        <circle cx="43" cy="7" r="1.8" fill="#fff" />
        <text x="51" y="16.5" className="fpv-small">
          Cinematic Wipe · 0.8s
        </text>
      </g>
    </Frame>
  );
}

/* 4 — Split Screen: 2 × 2 composition with an active frame */
function SplitScreen() {
  const tw = (PW - 30) / 2;
  const th = (PH - 30) / 2;
  const pals = [PAL.blue, PAL.violet, PAL.pink, PAL.teal];
  const x1 = 10 + tw + 10;
  const y1 = 10;
  return (
    <Frame label="Split screen composition preview">
      <rect width={PW} height={PH} fill="#070918" />
      {pals.map((pl, i) => (
        <SceneG key={i} x={10 + (i % 2) * (tw + 10)} y={10 + Math.floor(i / 2) * (th + 10)} w={tw} h={th} pal={pl} rx={10} stars={16} />
      ))}
      <g className="fpv-select">
        <rect x={x1 + 1} y={y1 + 1} width={tw - 2} height={th - 2} rx="9" fill="none" stroke="#C4B5FD" strokeWidth="2" className="fpv-glow-lav" />
        {[
          [x1 - 3, y1 - 3],
          [x1 + tw - 5, y1 - 3],
          [x1 - 3, y1 + th - 5],
          [x1 + tw - 5, y1 + th - 5],
        ].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="8" height="8" rx="2" fill="#fff" />
        ))}
      </g>
    </Frame>
  );
}

/* 5 — Audio Studio: waveform + live meters */
function AudioStudio() {
  const u = svgId(useId());
  const bars = [];
  for (let x = 6; x < PW - 46; x += 4) {
    const a = Math.abs(Math.sin(x * 0.035) * 0.55 + Math.sin(x * 0.13) * 0.3 + Math.sin(x * 0.5) * 0.15);
    bars.push([x, Math.max(3, a * 110)]);
  }
  return (
    <Frame label="Audio waveform preview">
      <defs>
        <Grad id={`${u}bg`} stops={[[0, '#0A0F2E'], [1, '#140A34']]} y2={1} />
        <Grad id={`${u}wv`} stops={[[0, '#5BE0FF'], [0.5, '#7B4DFF'], [1, '#FF7FC8']]} />
        <Grad id={`${u}mt`} stops={[[0, '#FF7FC8'], [0.3, '#A07BFF'], [1, '#2F6BFF']]} x2={0} y2={1} />
      </defs>
      <rect width={PW} height={PH} fill={`url(#${u}bg)`} />
      <g className="fpv-wave">
        {bars.map(([x, h]) => (
          <rect key={x} x={x} y={94 - h / 2} width="2.2" height={h} rx="1.1" fill={`url(#${u}wv)`} />
        ))}
      </g>
      <rect x="10" y="94" width={PW - 56} height="1" fill="#fff" fillOpacity="0.12" />
      {[
        [PW - 34, 0.82, 0],
        [PW - 22, 0.7, 1],
      ].map(([x, v, i]) => (
        <g key={x}>
          <rect x={x} y="24" width="7" height="140" rx="3.5" fill="#fff" fillOpacity="0.06" />
          <rect x={x} y={24 + 140 * (1 - v)} width="7" height={140 * v} rx="3.5" fill={`url(#${u}mt)`} className={`fpv-meter fpv-meter--${i}`} />
        </g>
      ))}
      <text x="12" y="21" className="fpv-mono">
        48 kHz · STEREO
      </text>
      <text x="12" y={PH - 13} className="fpv-mono fpv-mono--lav">
        −6.2 dB
      </text>
      <rect x="150" y="24" width="1.5" height="140" fill="#FF7FC8" className="fpv-glow-pink" />
    </Frame>
  );
}

/* 6 — Titles & Animation: animated title on a motion path */
function TitlesAnimation() {
  const u = svgId(useId());
  return (
    <Frame label="Animated title preview">
      <defs>
        <Grad id={`${u}bg`} stops={[[0, '#0B0830'], [0.6, '#1A0F40'], [1, '#2A0A30']]} y2={1} />
        <Grad id={`${u}tt`} stops={[[0, '#FFFFFF'], [0.5, '#C4B5FD'], [1, '#FF9CC9']]} />
        <Grad id={`${u}pg`} stops={[[0, '#7B4DFF'], [1, '#C44BD8']]} />
        <radialGradient id={`${u}gl`}>
          <stop offset="0" stopColor="#A07BFF" stopOpacity="0.35" />
          <stop offset="1" stopColor="#A07BFF" stopOpacity="0" />
        </radialGradient>
        <filter id={`${u}b3`}>
          <feGaussianBlur stdDeviation="1.5" />
        </filter>
        <filter id={`${u}b6`}>
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <rect width={PW} height={PH} fill={`url(#${u}bg)`} />
      <ellipse cx="180" cy="60" rx="120" ry="100" fill={`url(#${u}gl)`} />
      <path d="M20 108 C 90 108, 110 38, 200 48 S 300 28, 330 24" stroke="#C4B5FD" strokeOpacity="0.5" strokeWidth="1.4" strokeDasharray="4 4" fill="none" className="fpv-dash" />
      <circle cx="20" cy="108" r="3" fill="#C4B5FD" />
      <circle cx="330" cy="24" r="3" fill="#FF9CC9" />
      <g className="fpv-title">
        <text x={PW / 2 - 36} y="98" textAnchor="middle" className="fpv-title-text" fill="#C4B5FD" fillOpacity="0.08" filter={`url(#${u}b6)`}>
          FLARE EDIT
        </text>
        <text x={PW / 2 - 18} y="98" textAnchor="middle" className="fpv-title-text" fill="#C4B5FD" fillOpacity="0.14" filter={`url(#${u}b3)`}>
          FLARE EDIT
        </text>
        <text x={PW / 2} y="98" textAnchor="middle" className="fpv-title-text fpv-glow-violet" fill={`url(#${u}tt)`}>
          FLARE EDIT
        </text>
      </g>
      <rect x="20" y={PH - 34} width={PW - 40} height="2" rx="1" fill="#fff" fillOpacity="0.1" />
      <rect x="20" y={PH - 34} width="180" height="2" rx="1" fill={`url(#${u}pg)`} className="fpv-progress" />
      {[20, 92, 200, PW - 26].map((x, i) => (
        <rect key={x} x={x - 1} y={PH - 37} width="7" height="7" rx="1.5" fill="#fff" fillOpacity={i < 3 ? 1 : 0.4} transform={`rotate(45 ${x + 2.5} ${PH - 33.5})`} />
      ))}
      <text x="20" y={PH - 14} className="fpv-mono">
        00:00:02:14
      </text>
    </Frame>
  );
}

/* 7 — Color Grading: lift / gamma / gain wheels + RGB curves */
function ColorGrading() {
  const u = svgId(useId());
  const d = 72;
  const offsets = [
    [8, -10],
    [-12, 6],
    [10, 10],
  ];
  return (
    <Frame label="Color grading preview">
      <defs>
        <Grad id={`${u}bg`} stops={[[0, '#0A0C22'], [1, '#1A0A2E']]} y2={1} />
      </defs>
      <rect width={PW} height={PH} fill={`url(#${u}bg)`} />
      {['Lift', 'Gamma', 'Gain'].map((l, i) => {
        const x = 24 + i * ((PW - 48 - d) / 2);
        const y = 18;
        return (
          <g key={l}>
            <foreignObject x={x} y={y} width={d} height={d}>
              <div xmlns="http://www.w3.org/1999/xhtml" className="fpv-wheel" />
            </foreignObject>
            <circle cx={x + d / 2 + offsets[i][0]} cy={y + d / 2 + offsets[i][1]} r="5" fill="#fff" className={`fpv-dot fpv-dot--${i}`} />
            <text x={x + d / 2} y={y + d + 16} textAnchor="middle" className="fpv-small fpv-small--dim">
              {l}
            </text>
          </g>
        );
      })}
      <g transform={`translate(16 ${PH - 66})`}>
        <rect x="0.5" y="0.5" width="315" height="55" rx="8" fill="none" stroke="#fff" strokeOpacity="0.1" />
        <path d="M4 52 C 80 48, 120 20, 312 4" stroke="#5BE0FF" strokeWidth="1.6" fill="none" />
        <path d="M4 52 C 110 46, 170 30, 312 6" stroke="#A07BFF" strokeWidth="1.6" fill="none" />
        <path d="M4 52 C 60 40, 200 34, 312 8" stroke="#FF7FC8" strokeWidth="1.6" fill="none" />
      </g>
    </Frame>
  );
}

/* 8 — AI Creative Tools: subject detection + prompt bar */
function AICreative() {
  const u = svgId(useId());
  return (
    <Frame label="AI subject detection preview">
      <defs>
        <Grad id={`${u}tag`} stops={[[0, '#7B4DFF'], [1, '#FF7FC8']]} />
        <Grad id={`${u}bar`} stops={[[0, '#A07BFF', 0.8], [1, '#FF7FC8', 0.6]]} />
        <Grad id={`${u}go`} stops={[[0, '#7B4DFF'], [0.5, '#C44BD8'], [1, '#FF7FC8']]} y2={1} />
        <Grad id={`${u}scan`} stops={[[0, '#FF7FC8', 0], [0.5, '#FF7FC8', 0.7], [1, '#FF7FC8', 0]]} />
        <clipPath id={`${u}box`}>
          <rect x="120" y="36" width="120" height="96" rx="10" />
        </clipPath>
      </defs>
      <SceneG w={PW} h={PH} pal={PAL.violet} />
      <g clipPath={`url(#${u}box)`}>
        <rect x="120" y="36" width="120" height="2" fill={`url(#${u}scan)`} className="fpv-scan" />
      </g>
      <rect x="120.75" y="36.75" width="118.5" height="94.5" rx="10" fill="none" stroke="#fff" strokeOpacity="0.95" strokeWidth="1.5" strokeDasharray="6 4" className="fpv-march fpv-glow-pink" />
      <rect x="120" y="14" width="96" height="17" rx="6" fill={`url(#${u}tag)`} />
      <text x="127" y="26" className="fpv-tag">
        ✦ Subject · 98%
      </text>
      <g transform={`translate(${(PW - 262) / 2} ${PH - 42})`}>
        <rect width="262" height="34" rx="17" fill="#0A0C1A" fillOpacity="0.72" stroke={`url(#${u}bar)`} />
        <text x="14" y="21" className="fpv-small fpv-small--bright">
          Remove background, reframe to 9:16
        </text>
        <circle cx="245" cy="17" r="12" fill={`url(#${u}go)`} />
        <path d="M239.5 17h10M246 13l4 4-4 4" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </Frame>
  );
}

export const PREVIEWS = {
  video: VideoEditing,
  effects: EffectsFilters,
  transitions: Transitions,
  split: SplitScreen,
  audio: AudioStudio,
  titles: TitlesAnimation,
  color: ColorGrading,
  ai: AICreative,
};
