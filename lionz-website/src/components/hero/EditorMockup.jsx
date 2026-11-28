import { useEffect, useId, useRef } from 'react';
import Icon from '../Icon.jsx';
import { SceneG, PAL, waveBars } from '../Scene.jsx';
import { gradient, svgId } from '../../lib/color.js';
import './EditorMockup.css';

/*
 * FLARE EDIT interface from the Figma hero, authored at its native
 * 1600 × 660 size and scaled to the available width so every detail keeps
 * its exact proportions.
 */
const W = 1600;
const H = 660;
const VISIBLE_H = 594; // the hero frame crops the window here, then fades out
const HW = 160; // timeline track-header width

const abs = (x, y, w, h) => ({ left: x, top: y, width: w, height: h });

/* ------------------------------------------------------------------ */
/* Title bar                                                          */
/* ------------------------------------------------------------------ */
const TABS = ['Media', 'Edit', 'Color', 'Effects', 'Audio', 'Deliver'];

function TitleBar() {
  return (
    <div className="ed-titlebar">
      <div className="ed-lights">
        <span style={{ background: '#FF5F57' }} />
        <span style={{ background: '#FEBC2E' }} />
        <span style={{ background: '#28C840' }} />
      </div>
      <span className="ed-logo">FLARE EDIT</span>
      <div className="ed-tabs">
        {TABS.map((t) => (
          <span key={t} className={t === 'Edit' ? 'is-active' : ''}>
            {t}
          </span>
        ))}
      </div>
      <span className="ed-project">Aurora — Director’s Cut &nbsp;·&nbsp; 4K HDR &nbsp;·&nbsp; 24 fps</span>
      <div className="ed-avatars">
        {[
          ['#7FA2FF', '#7B4DFF'],
          ['#E58BE0', '#7B4DFF'],
          ['#FFB38A', '#E255C8'],
        ].map((c, i) => (
          <span key={i} style={{ background: gradient(c, '135deg') }} />
        ))}
      </div>
      <span className="ed-export">Export&nbsp;&nbsp;↗</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Media library                                                      */
/* ------------------------------------------------------------------ */
const CLIPS = [
  ['Opening_Drone', '0:12', PAL.drone],
  ['Aurora_Sky_4K', '0:18', PAL.aurora],
  ['City_Night', '0:09', PAL.city],
  ['Portrait_Slowmo', '0:15', PAL.portrait],
  ['Ending_Sunset', '0:21', PAL.sunset],
  ['Ocean_Waves', '0:11', PAL.ocean],
];

function Library() {
  return (
    <div className="ed-panel ed-library">
      <div className="ed-panel-head">
        <strong>Media Library</strong>
        <span>24 items</span>
      </div>
      <div className="ed-search">
        <Icon name="search" size={12} opacity={0.45} />
        <span>Search clips, audio, titles…</span>
      </div>
      <div className="ed-filters">
        {['All', 'Video', 'Audio', 'Titles'].map((f, i) => (
          <span key={f} className={i === 0 ? 'is-active' : ''}>
            {f}
          </span>
        ))}
      </div>
      <div className="ed-thumbs">
        {CLIPS.map(([name, dur, pal], i) => (
          <div key={name} className="ed-thumb-item">
            <div className={`ed-thumb ${i === 1 ? 'is-selected' : ''}`}>
              <svg viewBox="0 0 130 74" width="130" height="74" aria-hidden="true">
                <SceneG w={130} h={74} pal={pal} stars={14} sunX={(85 + ((i * 13) % 40)) / 130} />
              </svg>
              <span className="ed-duration">{dur}</span>
            </div>
            <span className="ed-thumb-name">{name}.mov</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Viewer                                                             */
/* ------------------------------------------------------------------ */
function AuroraFrame() {
  const u = svgId(useId());
  const vw = 617;
  const vh = 258;
  return (
    <svg className="ed-video" viewBox={`0 0 ${vw} ${vh}`} width={vw} height={vh} aria-label="Aurora — a FLAMESONE original">
      <defs>
        <linearGradient id={`${u}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#060A2A" />
          <stop offset="0.35" stopColor="#1C1A6B" />
          <stop offset="0.62" stopColor="#6B2FA8" />
          <stop offset="0.8" stopColor="#E0609E" />
          <stop offset="1" stopColor="#FFB38A" />
        </linearGradient>
        <linearGradient id={`${u}rib`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5BE0FF" stopOpacity="0" />
          <stop offset="0.3" stopColor="#7FA2FF" stopOpacity="0.55" />
          <stop offset="0.6" stopColor="#C4B5FD" stopOpacity="0.5" />
          <stop offset="1" stopColor="#E58BE0" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${u}sun`}>
          <stop offset="0" stopColor="#FFF4E8" />
          <stop offset="0.25" stopColor="#FFC59E" stopOpacity="0.9" />
          <stop offset="0.55" stopColor="#FF7FB5" stopOpacity="0.35" />
          <stop offset="1" stopColor="#FF7FB5" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={vw} height={vh} fill={`url(#${u}sky)`} />
      {Array.from({ length: 70 }, (_, i) => (
        <circle key={i} cx={(i * 97) % vw} cy={(i * 53) % 120} r={((i * 7) % 3) * 0.4 + 0.4} fill="#fff" fillOpacity={0.25 + ((i * 13) % 10) / 20} className={i % 7 === 0 ? 'twinkle' : undefined} style={{ animationDelay: `${(i % 5) * 0.6}s` }} />
      ))}
      <g className="ed-aurora" transform="translate(0 10)">
        <path d={`M0 90 C 120 30, 240 120, 360 60 S 560 20, ${vw} 70 L ${vw} 100 C 520 60, 420 140, 300 100 S 100 70, 0 120 Z`} fill={`url(#${u}rib)`} />
        <path d={`M0 60 C 150 10, 300 80, 420 40 S 560 10, ${vw} 40 L ${vw} 52 C 520 30, 400 70, 300 60 S 120 40, 0 74 Z`} fill={`url(#${u}rib)`} fillOpacity="0.6" />
      </g>
      <circle cx={vw / 2} cy={203} r={75} fill={`url(#${u}sun)`} />
      <g transform={`translate(0 ${vh - 110})`}>
        <path d={`M0 60 L60 34 L110 52 L170 18 L230 46 L290 30 L340 50 L400 22 L470 48 L530 28 L580 44 L${vw} 30 V110 H0Z`} fill="#2A1450" fillOpacity="0.85" />
        <path d={`M0 78 L80 52 L150 70 L230 44 L310 72 L390 50 L470 74 L560 56 L${vw} 66 V110 H0Z`} fill="#120A2E" />
        <path d={`M0 96 L120 80 L260 92 L380 78 L520 94 L${vw} 84 V110 H0Z`} fill="#05061A" />
      </g>
      <rect x="24.5" y="18.5" width={vw - 49} height={vh - 37} fill="none" stroke="#fff" strokeOpacity="0.12" strokeDasharray="4 4" />
      <text x={vw / 2} y="121" textAnchor="middle" className="ed-video-title">
        A  U  R  O  R  A
      </text>
      <text x={vw / 2} y="143" textAnchor="middle" className="ed-video-sub">
        A FLAMESONE ORIGINAL
      </text>
      <circle cx={vw - 70.5} cy={31.5} r={3.5} fill="#FF4F8B" className="rec-dot" />
      <text x={vw - 62} y="35" className="ed-video-rec">
        REC
      </text>
    </svg>
  );
}

function Viewer({ timecodeRef }) {
  return (
    <div className="ed-panel ed-viewer">
      <div className="ed-viewer-head">
        <strong>Viewer</strong>
        <span>Timeline 1 &nbsp;·&nbsp; Aurora_Sky_4K.mov</span>
        <span className="ed-fit">Fit&nbsp; 62% &nbsp;⌄</span>
      </div>
      <div className="ed-video-wrap">
        <AuroraFrame />
      </div>
      <div className="ed-transport">
        <span className="ed-tc" ref={timecodeRef}>
          00:01:24:12
        </span>
        <div className="ed-controls">
          <Icon name="prev" size={16} opacity={0.6} />
          <Icon name="back" size={16} opacity={0.6} />
          <span className="ed-play">
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3 1.5v9L10 6 3 1.5z" fill="#fff" />
            </svg>
          </span>
          <Icon name="fwd" size={16} opacity={0.6} />
          <Icon name="next" size={16} opacity={0.6} />
        </div>
        <span className="ed-tc ed-tc--total">00:03:48:00</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Inspector                                                          */
/* ------------------------------------------------------------------ */
function Slider({ y, label, value, pct, grad = ['#3D6BFF', '#7B4DFF'] }) {
  return (
    <div className="ed-slider" style={{ top: y }}>
      <div className="ed-slider-row">
        <span>{label}</span>
        <span className="mono">{value}</span>
      </div>
      <div className="ed-slider-track">
        <div className="ed-slider-fill" style={{ width: `${pct * 100}%`, background: gradient(grad) }} />
        <span className="ed-slider-knob" style={{ left: `${pct * 100}%` }} />
      </div>
    </div>
  );
}

function Inspector() {
  return (
    <div className="ed-panel ed-inspector">
      <div className="ed-insp-tabs">
        {['Video', 'Audio', 'Color', 'Info'].map((t, i) => (
          <span key={t} className={i === 0 ? 'is-active' : ''}>
            {t}
          </span>
        ))}
      </div>
      <span className="ed-sec" style={{ top: 50 }}>
        TRANSFORM
      </span>
      <div className="ed-fields">
        <div className="ed-field">
          <span>X</span>
          <b>960.0</b>
        </div>
        <div className="ed-field">
          <span>Y</span>
          <b>540.0</b>
        </div>
      </div>
      <Slider y={108} label="Scale" value="112%" pct={0.62} />
      <Slider y={144} label="Opacity" value="100%" pct={1} grad={['#7B4DFF', '#E58BE0']} />
      <span className="ed-sec" style={{ top: 186 }}>
        COLOR WHEELS
      </span>
      <div className="ed-wheels">
        {[
          ['Lift', 6, -7],
          ['Gamma', -8, 5],
          ['Gain', 10, 8],
        ].map(([l, dx, dy]) => (
          <div key={l} className="ed-wheel-wrap">
            <div className="ed-wheel">
              <span className="ed-wheel-dot" style={{ transform: `translate(${dx}px, ${dy}px)` }} />
            </div>
            <span>{l}</span>
          </div>
        ))}
      </div>
      <span className="ed-sec" style={{ top: 300 }}>
        EFFECTS
      </span>
      <div className="ed-effect">
        <span>Cinematic Glow</span>
        <span className="ed-toggle" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Timeline                                                           */
/* ------------------------------------------------------------------ */
const TRACKS = [
  ['V3', 'Titles', 58, 28, '#C4B5FD'],
  ['V2', 'Overlays', 90, 28, '#E58BE0'],
  ['V1', 'Main', 122, 42, '#7FA2FF'],
  ['A1', 'Dialogue', 168, 32, '#5BE0FF'],
  ['A2', 'Score', 204, 32, '#A07BFF'],
  ['A3', 'SFX', 240, 28, '#FF8FC0'],
];

const OVERLAY_CLIPS = [
  [420, 60, 230, 'T  AURORA — Main Title', ['#8A7BFF', '#C4B5FD']],
  [1010, 60, 180, 'T  Lower Third', ['#7B4DFF', '#B9A8FF']],
  [300, 92, 230, '✦  Light Leak 04', ['#E255C8', '#FFB38A']],
  [760, 92, 320, '✦  Particles — Stardust', ['#7B4DFF', '#E58BE0']],
  [1300, 92, 200, '✦  Lens Flare', ['#3D6BFF', '#C44BD8']],
];

const MAIN_CLIPS = [
  [HW + 2, 248, 'Opening_Drone.mov', PAL.drone],
  [HW + 254, 272, 'Aurora_Sky_4K.mov', PAL.aurora],
  [HW + 530, 268, 'City_Night.mov', PAL.city],
  [HW + 802, 270, 'Portrait_Slowmo.mov', PAL.portrait],
  [HW + 1076, W - HW - 1078, 'Ending_Sunset.mov', PAL.sunset],
];

const AUDIO_CLIPS = [
  [HW + 2, 170, 520, 28, 'Dialogue_Take3.wav', ['#0E3A6B', '#1C4FA8'], '#7FE0FF', 1],
  [HW + 600, 170, 470, 28, 'Dialogue_Take5.wav', ['#0E3A6B', '#1C4FA8'], '#7FE0FF', 3],
  [HW + 2, 206, W - HW - 4, 28, 'Aurora_Score_Final.wav', ['#2A1460', '#4A2AA8', '#2A1460'], '#C4B5FD', 2],
  [HW + 180, 242, 90, 24, '♪ Whoosh', ['#6B1A5A', '#C44BD8'], '#FFC0E0', 5],
  [HW + 520, 242, 120, 24, '♪ Rise', ['#6B1A5A', '#C44BD8'], '#FFC0E0', 6],
  [HW + 900, 242, 80, 24, '♪ Hit', ['#6B1A5A', '#C44BD8'], '#FFC0E0', 7],
  [HW + 1200, 242, 110, 24, '♪ Shimmer', ['#6B1A5A', '#C44BD8'], '#FFC0E0', 8],
];

function Clip({ x, y, w, h, label, grad, selected, children }) {
  return (
    <div className={`ed-clip ${selected ? 'is-selected' : ''}`} style={{ ...abs(x, y, w, h), background: gradient(grad) }}>
      {children}
      <span className="ed-clip-sheen" />
      <span className="ed-clip-label">{label}</span>
    </div>
  );
}

function Wave({ w, h, color, seed }) {
  return (
    <svg className="ed-wave" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {waveBars(w, h, seed).map((b) => (
        <rect key={b.x} x={b.x} y={b.y} width={b.w} height={b.h} rx="0.8" fill={color} />
      ))}
    </svg>
  );
}

function Timeline({ playheadRef, timecodeRef }) {
  const rulerW = W - HW;
  const labels = [];
  for (let x = 0, i = 0; x < rulerW - 40; x += 100, i++) {
    const s = i * 8;
    labels.push({ x, t: `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` });
  }
  return (
    <div className="ed-timeline">
      <div className="ed-tl-toolbar">
        <div className="ed-tools">
          {['select', 'blade', 'ripple', 'lift'].map((t, i) => (
            <span key={t} className={i === 0 ? 'is-active' : ''}>
              <Icon name={t} size={14} opacity={i === 0 ? 0.95 : 0.55} />
            </span>
          ))}
        </div>
        <span className="ed-snap">
          Snapping <span className="ed-toggle ed-toggle--sm" />
        </span>
        <span className="ed-tl-tc" ref={timecodeRef}>
          00:01:24:12
        </span>
        <div className="ed-zoom">
          <span>−</span>
          <div className="ed-zoom-track">
            <div className="ed-zoom-fill" />
            <span className="ed-zoom-knob" />
          </div>
          <span>+</span>
        </div>
      </div>

      <div className="ed-ruler" style={{ left: HW, width: rulerW }}>
        <svg width={rulerW} height="22" aria-hidden="true">
          {Array.from({ length: Math.floor(rulerW / 20) + 1 }, (_, i) => {
            const x = i * 20;
            const big = x % 100 === 0;
            return <rect key={x} x={x} y={big ? 8 : 14} width="1" height={big ? 14 : 8} fill="#fff" fillOpacity={big ? 0.35 : 0.15} />;
          })}
        </svg>
        {labels.map((l) => (
          <span key={l.x} style={{ left: l.x + 4 }}>
            {l.t}
          </span>
        ))}
      </div>

      {TRACKS.map(([id, name, y, h, c]) => (
        <div key={id}>
          <div className="ed-track-head" style={abs(0, y, HW - 6, h)}>
            <span className="ed-track-badge" style={{ color: c, background: `${c}2E` }}>
              {id}
            </span>
            <span className="ed-track-name">{name}</span>
            <Icon name="eye" size={12} opacity={0.35} strokeWidth={1.3} />
            <Icon name="lock" size={12} opacity={0.25} strokeWidth={1.3} />
          </div>
          <div className="ed-lane" style={abs(HW, y, W - HW, h)} />
        </div>
      ))}

      {OVERLAY_CLIPS.map(([x, y, w, label, grad]) => (
        <Clip key={label} x={x} y={y} w={w} h={24} label={label} grad={grad} />
      ))}

      {MAIN_CLIPS.map(([x, w, label, pal], i) => (
        <div key={label}>
          {i > 0 && <span className="ed-transition" style={abs(x - 10, 126, 18, 34)} />}
          <Clip x={x} y={124} w={w} h={38} label={label} grad={[pal[0], pal[1], pal[0]]} selected={i === 1}>
            <span
              className="ed-filmstrip"
              style={{ background: `linear-gradient(180deg, ${pal[0]}, ${pal[1]} 55%, ${pal[2]})` }}
            />
          </Clip>
        </div>
      ))}

      {AUDIO_CLIPS.map(([x, y, w, h, label, grad, color, seed]) => (
        <Clip key={label} x={x} y={y} w={w} h={h} label={label} grad={grad}>
          <Wave w={w} h={h > 26 ? 14 : 10} color={color} seed={seed} />
        </Clip>
      ))}

      <div className="ed-playhead" ref={playheadRef}>
        <svg width="14" height="16" viewBox="0 0 14 16" aria-hidden="true">
          <path d="M1 2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v7l-6 7-6-7V2z" fill="#FF7FC8" />
        </svg>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Floating glass cards                                               */
/* ------------------------------------------------------------------ */
function FloatingCards() {
  return (
    <>
      <div className="float-card float-card--ai" style={abs(-120, 256, 236, 128)}>
        <span className="float-card__label">AI SCENE DETECT</span>
        <strong>12 scenes found</strong>
        <div className="float-card__scenes">
          {[
            ['#2F5BFF', '#7FA2FF'],
            ['#7B4DFF', '#C4B5FD'],
            ['#C44BD8', '#FF9CC9'],
            ['#1C2FA8', '#5BE0FF'],
            ['#E255C8', '#FFB38A'],
          ].map((c, i) => (
            <span key={i} style={{ background: gradient(c, '135deg'), animationDelay: `${i * 0.12}s` }} />
          ))}
        </div>
      </div>
      <div className="float-card float-card--render" style={abs(1476, 392, 250, 112)}>
        <span className="float-card__label">RENDERING &nbsp;·&nbsp; 8K HDR</span>
        <div className="float-card__row">
          <strong>Aurora_Final.lnz</strong>
          <span className="mono">72%</span>
        </div>
        <div className="float-card__progress">
          <span />
        </div>
        <span className="float-card__meta">≈ 00:42 remaining</span>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Mockup root                                                        */
/* ------------------------------------------------------------------ */
const FPS = 24;
const formatTC = (seconds) => {
  const total = Math.max(0, seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  const f = Math.floor((total % 1) * FPS);
  return [h, m, s, f].map((n) => String(n).padStart(2, '0')).join(':');
};

export default function EditorMockup() {
  const stageRef = useRef(null);
  const tiltRef = useRef(null);
  const playheadRef = useRef(null);
  const tcViewerRef = useRef(null);
  const tcTimelineRef = useRef(null);

  // Scale the 1600px-wide composition to the stage width.
  useEffect(() => {
    const stage = stageRef.current;
    const ro = new ResizeObserver(([entry]) => {
      stage.style.setProperty('--s', String(entry.contentRect.width / W));
    });
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  // Playhead sweep + live timecode (DOM-driven, no React re-renders).
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const START = 540;
    const MIN = HW + 120;
    const MAX = W - 60;
    const SPEED = 38; // px per second
    let x = START;
    let last = performance.now();
    let raf;
    const paint = () => {
      if (playheadRef.current) playheadRef.current.style.transform = `translateX(${x}px)`;
      const t = formatTC(84.5 + ((x - START) / 100) * 8);
      if (tcViewerRef.current) tcViewerRef.current.textContent = t;
      if (tcTimelineRef.current) tcTimelineRef.current.textContent = t;
    };
    paint();
    if (reduce) return;
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      x += SPEED * dt;
      if (x > MAX) x = MIN;
      paint();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Gentle pointer-driven tilt for depth.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.matchMedia('(hover: none)').matches) return;
    const hero = stageRef.current?.closest('.hero');
    const el = tiltRef.current;
    if (!hero || !el) return;
    let raf;
    const onMove = (e) => {
      const r = hero.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty('--rx', `${(-ny * 3).toFixed(2)}deg`);
        el.style.setProperty('--ry', `${(nx * 4).toFixed(2)}deg`);
      });
    };
    const onLeave = () => {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    };
    hero.addEventListener('pointermove', onMove);
    hero.addEventListener('pointerleave', onLeave);
    return () => {
      hero.removeEventListener('pointermove', onMove);
      hero.removeEventListener('pointerleave', onLeave);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="editor-stage" ref={stageRef} aria-label="FLARE EDIT interface preview" role="img">
      <div className="editor-clip" style={{ height: `calc(${VISIBLE_H}px * var(--s, 1))` }}>
        <div className="editor-rise">
          <div className="editor-tilt" ref={tiltRef}>
            <div className="editor-scale" style={{ width: W, height: H }}>
              <span className="editor-rim" />
              <div className="editor" aria-hidden="true">
                <TitleBar />
                <div className="ed-body">
                  <Library />
                  <Viewer timecodeRef={tcViewerRef} />
                  <Inspector />
                </div>
                <Timeline playheadRef={playheadRef} timecodeRef={tcTimelineRef} />
              </div>
              <FloatingCards />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
