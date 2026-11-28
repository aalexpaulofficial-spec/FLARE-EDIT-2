import { useId } from 'react';
import Icon from '../components/Icon.jsx';
import { SceneG, PAL, waveBars } from '../components/Scene.jsx';
import { gradient, rgba, svgId } from '../lib/color.js';
import { priceOf, fmtUSD, fmtINR } from '../data/pricing.js';

const PLAN_OF = { V1: 'lionz', V2: 'plus', V3: 'pro', V4: 'ultra' };

/*
 * FLARE EDIT by FLAMESONE — desktop editor UI concept.
 * A fixed 1920 × 1080 composition, rendered at 2× for a 4K still.
 */

const EDITIONS = [
  {
    v: 'V1',
    name: 'FLARE EDIT',
    tagline: 'Essential Editing',
    colors: ['#2F6BFF', '#5BE0FF'],
    accent: '#8FD8FF',
    features: ['Media import', 'Timeline', 'Trim', 'Split', 'Titles', 'Audio', 'Basic effects', 'Transitions', 'Split-screen', 'Export'],
  },
  {
    v: 'V2',
    name: 'FLARE EDIT PLUS',
    tagline: 'Enhanced Creativity',
    colors: ['#3D6BFF', '#8A6BFF'],
    accent: '#AFBDFF',
    features: ['Advanced effects', 'Transitions', 'Keyframes', 'Masks', 'Color grading', 'Speed controls', 'Enhanced timeline'],
  },
  {
    v: 'V3',
    name: 'FLARE EDIT PRO',
    tagline: 'Professional Editing',
    colors: ['#7B4DFF', '#C4B5FD'],
    accent: '#CDBFFF',
    features: ['Multi-layer compositing', 'Cinematic color tools', 'Precision controls', 'Advanced audio', 'Pro workflow'],
  },
  {
    v: 'V4',
    name: 'FLARE EDIT ULTRA',
    tagline: 'AI Creative Studio',
    colors: ['#7B4DFF', '#C44BD8', '#FF7FC8'],
    accent: '#F6B0E6',
    active: true,
    features: ['AI editing', 'Auto captions', 'Background & object removal', 'AI video generation', 'Smart reframing', 'AI creative tools'],
  },
];

/* ======================================================================= */
/* Toolbar                                                                 */
/* ======================================================================= */
function Toolbar() {
  return (
    <header className="c-toolbar">
      <div className="c-lights">
        <span style={{ background: '#FF5F57' }} />
        <span style={{ background: '#FEBC2E' }} />
        <span style={{ background: '#28C840' }} />
      </div>
      <div className="c-brand">
        <span className="c-brand__flames">FLAMESONE</span>
        <span className="c-brand__sep" />
        <span className="c-brand__lionz">FLARE EDIT</span>
      </div>
      <div className="c-project">
        <Icon name="film" size={14} opacity={0.55} />
        <span>Aurora — Director’s Cut</span>
        <Icon name="chevronDown" size={12} opacity={0.5} />
      </div>

      <div className="c-selector" role="tablist" aria-label="FLARE EDIT edition">
        {EDITIONS.map((e) => (
          <span key={e.v} className={`c-seg ${e.active ? 'is-active' : ''}`} style={e.active ? { background: gradient(e.colors) } : undefined}>
            <b>{e.v}</b>
            {e.name.replace('FLARE EDIT ', '') === 'FLARE EDIT' ? 'FLARE EDIT' : e.name.replace('FLARE EDIT ', '')}
            {e.active && <span className="c-seg__spark">✦</span>}
          </span>
        ))}
        <span className="c-selector__free">FROM $10 · ₹880</span>
      </div>

      <div className="c-toolbar__right">
        <span className="c-saved">
          <Icon name="cloud" size={14} opacity={0.6} /> Saved
        </span>
        <div className="c-avatars">
          {[
            ['#7FA2FF', '#7B4DFF'],
            ['#E58BE0', '#7B4DFF'],
            ['#FFB38A', '#E255C8'],
          ].map((c, i) => (
            <span key={i} style={{ background: gradient(c, '135deg') }} />
          ))}
        </div>
        <span className="c-btn c-btn--glass">
          <Icon name="share" size={13} /> Share
        </span>
        <span className="c-btn c-btn--primary">
          Export <Icon name="arrowRight" size={13} strokeWidth={1.8} />
        </span>
      </div>
    </header>
  );
}

/* ======================================================================= */
/* Edition strip — all four versions                                       */
/* ======================================================================= */
function EditionStrip() {
  return (
    <section className="c-editions" aria-label="FLARE EDIT editions">
      {EDITIONS.map((e) => {
        const mid = e.colors[Math.floor(e.colors.length / 2)];
        const last = e.colors[e.colors.length - 1];
        return (
          <article
            key={e.v}
            className={`c-edition ${e.active ? 'is-active' : ''}`}
            style={{
              '--border': `linear-gradient(135deg, ${rgba(e.colors[0], e.active ? 0.95 : 0.45)}, ${rgba(last, e.active ? 0.7 : 0.22)} 55%, rgba(255,255,255,0.05))`,
              '--glow': rgba(mid, e.active ? 0.45 : 0.12),
              '--tint': `radial-gradient(ellipse 80% 120% at 0% 0%, ${rgba(mid, e.active ? 0.32 : 0.16)}, transparent 70%)`,
            }}
          >
            <div className="c-edition__head">
              <span className="c-edition__emblem" style={{ background: gradient(e.colors, '135deg'), boxShadow: `0 6px 18px -4px ${rgba(mid, 0.6)}, inset 0 1px 0 rgba(255,255,255,0.4)` }}>
                {e.v}
              </span>
              <div className="c-edition__titles">
                <span className="c-edition__name">
                  FLARE EDIT
                  {e.name !== 'FLARE EDIT' && (
                    <span style={{ background: gradient(e.colors.length > 2 ? e.colors.slice(1) : [e.colors[0], e.accent]), WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
                      {' '}
                      {e.name.replace('FLARE EDIT ', '')}
                    </span>
                  )}
                </span>
                <span className="c-edition__tag" style={{ color: e.accent }}>
                  {e.tagline}
                </span>
              </div>
              <div className="c-edition__price">
                {e.active && (
                  <span className="c-edition__active">
                    <Icon name="check" size={10} strokeWidth={2.4} /> ACTIVE
                  </span>
                )}
                <span className="c-edition__free" style={{ color: e.accent, borderColor: rgba(e.accent, 0.45), background: gradient(e.colors, '90deg', 0.18) }}>
                  {fmtUSD(priceOf(PLAN_OF[e.v]).usd)} · {fmtINR(priceOf(PLAN_OF[e.v]).inr)}
                </span>
              </div>
            </div>
            <p className="c-edition__features">
              {e.features.map((f, i) => (
                <span key={f}>
                  {f}
                  {i < e.features.length - 1 && <i style={{ color: e.accent }}> · </i>}
                </span>
              ))}
            </p>
          </article>
        );
      })}
    </section>
  );
}

/* ======================================================================= */
/* Left: tool rail + media library                                         */
/* ======================================================================= */
const RAIL = [
  ['folder', 'Media', true],
  ['wand', 'Effects'],
  ['transition', 'Transitions'],
  ['title', 'Titles'],
  ['music', 'Audio'],
  ['color', 'Color'],
  ['sparkle', 'AI', false, true],
];

const MEDIA = [
  ['Opening_Drone', '0:12', PAL.drone, '4K'],
  ['Aurora_Sky_4K', '0:18', PAL.aurora, '4K'],
  ['City_Night', '0:09', PAL.city, 'HD'],
  ['Portrait_Slowmo', '0:15', PAL.portrait, '4K'],
  ['Ending_Sunset', '0:21', PAL.sunset, '4K'],
  ['Ocean_Waves', '0:11', PAL.ocean, '4K'],
];

function ToolRail() {
  return (
    <nav className="c-rail" aria-label="Tools">
      {RAIL.map(([icon, label, active, ai]) => (
        <span key={label} className={`c-rail__item ${active ? 'is-active' : ''} ${ai ? 'is-ai' : ''}`}>
          <span className="c-rail__icon">
            <Icon name={icon} size={18} strokeWidth={1.5} />
          </span>
          {label}
        </span>
      ))}
      <span className="c-rail__spacer" />
      <span className="c-rail__item">
        <span className="c-rail__icon">
          <Icon name="gear" size={18} strokeWidth={1.4} opacity={0.7} />
        </span>
      </span>
    </nav>
  );
}

function MediaLibrary() {
  return (
    <aside className="c-panel c-library">
      <div className="c-panel__head">
        <div className="c-tabs">
          <span className="is-active">Project</span>
          <span>Library</span>
          <span>Stock</span>
        </div>
        <span className="c-import">
          <Icon name="plus" size={12} strokeWidth={2} /> Import
        </span>
      </div>
      <div className="c-search">
        <Icon name="search" size={13} opacity={0.45} />
        <span>Search media, audio, titles…</span>
        <kbd>⌘K</kbd>
      </div>
      <div className="c-chips">
        <span className="is-active">All · 24</span>
        <span>
          <Icon name="film" size={11} opacity={0.6} /> Video
        </span>
        <span>
          <Icon name="music" size={11} opacity={0.6} /> Audio
        </span>
        <span>
          <Icon name="image" size={11} opacity={0.6} /> Stills
        </span>
      </div>
      <div className="c-folder">
        <Icon name="chevronDown" size={11} opacity={0.5} />
        <Icon name="folder" size={13} color="#AFBDFF" />
        <span>Aurora Footage</span>
        <em>12</em>
      </div>
      <div className="c-thumbs">
        {MEDIA.map(([name, dur, pal, q], i) => (
          <div key={name} className="c-thumb-item">
            <div className={`c-thumb ${i === 1 ? 'is-selected' : ''} ${i === 4 ? 'is-used' : ''}`}>
              <svg viewBox="0 0 132 74" width="132" height="74" aria-hidden="true">
                <SceneG w={132} h={74} pal={pal} stars={14} sunX={(86 + ((i * 13) % 40)) / 132} />
              </svg>
              <span className="c-thumb__q">{q}</span>
              <span className="c-thumb__dur">{dur}</span>
            </div>
            <span className="c-thumb__name">{name}.mov</span>
          </div>
        ))}
      </div>
      <div className="c-audio-list">
        {[
          ['Aurora_Score_Final.wav', '3:48', '#A07BFF'],
          ['Dialogue_Take5.wav', '0:42', '#5BE0FF'],
        ].map(([n, d, c], i) => (
          <div key={n} className="c-audio-item">
            <span className="c-audio-item__icon" style={{ background: rgba(c, 0.18), color: c }}>
              <Icon name={i === 0 ? 'music' : 'mic'} size={13} />
            </span>
            <span className="c-audio-item__name">{n}</span>
            <span className="c-audio-item__dur">{d}</span>
          </div>
        ))}
      </div>
    </aside>
  );
}

/* ======================================================================= */
/* Viewer                                                                  */
/* ======================================================================= */
function CinematicFrame({ w, h }) {
  const u = svgId(useId());
  const horizon = h * 0.66;
  return (
    <svg className="c-frame" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-label="Aurora — cinematic preview">
      <defs>
        <linearGradient id={`${u}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#040722" />
          <stop offset="0.3" stopColor="#10125A" />
          <stop offset="0.55" stopColor="#4A2396" />
          <stop offset="0.72" stopColor="#B24A9E" />
          <stop offset="0.86" stopColor="#FF8FA8" />
          <stop offset="1" stopColor="#FFC59E" />
        </linearGradient>
        <linearGradient id={`${u}lake`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF9FB2" stopOpacity="0.55" />
          <stop offset="0.35" stopColor="#5A2A9E" stopOpacity="0.6" />
          <stop offset="1" stopColor="#060820" />
        </linearGradient>
        <linearGradient id={`${u}rib`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5BE0FF" stopOpacity="0" />
          <stop offset="0.25" stopColor="#5BE0FF" stopOpacity="0.5" />
          <stop offset="0.5" stopColor="#8FB4FF" stopOpacity="0.55" />
          <stop offset="0.75" stopColor="#C4B5FD" stopOpacity="0.45" />
          <stop offset="1" stopColor="#E58BE0" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${u}sun`}>
          <stop offset="0" stopColor="#FFF6EC" />
          <stop offset="0.18" stopColor="#FFD3AE" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#FF8FB8" stopOpacity="0.4" />
          <stop offset="1" stopColor="#FF8FB8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${u}vig`} cx="0.5" cy="0.5" r="0.75">
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.55" />
        </radialGradient>
        <filter id={`${u}blur`}>
          <feGaussianBlur stdDeviation="6" />
        </filter>
        <filter id={`${u}soft`}>
          <feGaussianBlur stdDeviation="1.2" />
        </filter>
        <clipPath id={`${u}clip`}>
          <rect width={w} height={h} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${u}clip)`}>
        <rect width={w} height={h} fill={`url(#${u}sky)`} />
        {Array.from({ length: 160 }, (_, i) => (
          <circle key={i} cx={(i * 97.3) % w} cy={(i * 53.7) % (h * 0.5)} r={((i * 7) % 3) * 0.45 + 0.35} fill="#fff" fillOpacity={0.2 + ((i * 13) % 10) / 16} />
        ))}
        <g filter={`url(#${u}blur)`}>
          <path d={`M0 ${h * 0.3} C ${w * 0.2} ${h * 0.08}, ${w * 0.38} ${h * 0.36}, ${w * 0.56} ${h * 0.18} S ${w * 0.86} ${h * 0.04}, ${w} ${h * 0.16} L ${w} ${h * 0.26} C ${w * 0.84} ${h * 0.16}, ${w * 0.7} ${h * 0.36}, ${w * 0.52} ${h * 0.3} S ${w * 0.16} ${h * 0.24}, 0 ${h * 0.42} Z`} fill={`url(#${u}rib)`} />
          <path d={`M0 ${h * 0.2} C ${w * 0.25} ${h * 0.02}, ${w * 0.45} ${h * 0.22}, ${w * 0.64} ${h * 0.1} S ${w * 0.9} ${h * 0.02}, ${w} ${h * 0.06} L ${w} ${h * 0.11} C ${w * 0.86} ${h * 0.08}, ${w * 0.7} ${h * 0.2}, ${w * 0.56} ${h * 0.17} S ${w * 0.2} ${h * 0.12}, 0 ${h * 0.27} Z`} fill={`url(#${u}rib)`} fillOpacity="0.6" />
        </g>
        <circle cx={w * 0.5} cy={horizon - 6} r={h * 0.36} fill={`url(#${u}sun)`} />
        {/* far range */}
        <path d={`M0 ${horizon - 40} L${w * 0.07} ${horizon - 78} L${w * 0.13} ${horizon - 56} L${w * 0.2} ${horizon - 104} L${w * 0.28} ${horizon - 62} L${w * 0.35} ${horizon - 86} L${w * 0.42} ${horizon - 48} L${w * 0.6} ${horizon - 52} L${w * 0.67} ${horizon - 96} L${w * 0.74} ${horizon - 64} L${w * 0.82} ${horizon - 118} L${w * 0.9} ${horizon - 70} L${w} ${horizon - 92} V${horizon} H0Z`} fill="#3A1E78" fillOpacity="0.75" />
        {/* near range */}
        <path d={`M0 ${horizon - 12} L${w * 0.1} ${horizon - 46} L${w * 0.18} ${horizon - 26} L${w * 0.27} ${horizon - 58} L${w * 0.36} ${horizon - 20} L${w * 0.64} ${horizon - 22} L${w * 0.73} ${horizon - 54} L${w * 0.82} ${horizon - 30} L${w * 0.92} ${horizon - 62} L${w} ${horizon - 34} V${horizon} H0Z`} fill="#1A0E40" />
        {/* lake + reflection */}
        <rect y={horizon} width={w} height={h - horizon} fill={`url(#${u}lake)`} />
        <ellipse cx={w * 0.5} cy={horizon + 4} rx={w * 0.16} ry={10} fill="#FFE0C8" fillOpacity="0.55" filter={`url(#${u}blur)`} />
        {Array.from({ length: 14 }, (_, i) => (
          <rect key={i} x={w * 0.5 - (90 - i * 5)} y={horizon + 12 + i * 8} width={(90 - i * 5) * 2} height="1.5" rx="0.75" fill="#FFD9C4" fillOpacity={0.5 - i * 0.03} />
        ))}
        {/* foreground rock + figure */}
        <path d={`M${w * 0.54} ${h} L${w * 0.55} ${h - 70} Q${w * 0.6} ${h - 96} ${w * 0.66} ${h - 84} L${w * 0.72} ${h - 60} L${w * 0.76} ${h} Z`} fill="#05061A" />
        <path d={`M0 ${h} L0 ${h - 40} Q${w * 0.08} ${h - 60} ${w * 0.16} ${h - 30} L${w * 0.22} ${h} Z`} fill="#05061A" />
        <g transform={`translate(${w * 0.625} ${h - 92})`} fill="#04050F">
          <circle cx="0" cy="-34" r="5.2" />
          <path d="M-6 -27 Q0 -29 6 -27 L7.5 -8 L5 -8 L4.5 6 L1.6 6 L0.6 -6 L-0.6 -6 L-1.6 6 L-4.5 6 L-5 -8 L-7.5 -8 Z" />
          <path d="M6 -24 L14 -36 L15.5 -35 L8 -21 Z" />
        </g>
        <rect width={w} height={h} fill={`url(#${u}vig)`} />

        {/* ULTRA overlays: smart reframe, subject detection, auto captions */}
        <rect x={w * 0.625 - 92} y="18" width="184" height={h - 36} rx="6" fill="none" stroke="#C4B5FD" strokeOpacity="0.75" strokeWidth="1.4" strokeDasharray="7 5" />
        <rect x={w * 0.625 - 92} y="18" width="184" height={h - 36} rx="6" fill="#C4B5FD" fillOpacity="0.04" />
        <g transform={`translate(${w * 0.625 - 92} 0)`}>
          <rect x="0" y="-1" width="114" height="19" rx="5" fill="#0A0C1A" fillOpacity="0.75" />
          <text x="9" y="12.5" className="c-ov c-ov--lav">
            SMART REFRAME · 9:16
          </text>
        </g>
        <rect x={w * 0.625 - 26} y={h - 142} width="52" height="66" rx="5" fill="none" stroke="#fff" strokeWidth="1.5" strokeDasharray="5 3" filter={`url(#${u}soft)`} opacity="0.9" />
        <rect x={w * 0.625 - 26} y={h - 142} width="52" height="66" rx="5" fill="none" stroke="#FF8FCB" strokeWidth="1.2" strokeDasharray="5 3" />
        <g transform={`translate(${w * 0.625 - 26} ${h - 162})`}>
          <rect width="104" height="17" rx="5" fill="#C44BD8" />
          <text x="8" y="12" className="c-ov">
            ✦ Subject · 99.2%
          </text>
        </g>
        <g transform={`translate(${w / 2} ${h - 40})`}>
          <rect x="-238" y="-17" width="476" height="34" rx="8" fill="#05061A" fillOpacity="0.62" />
          <text x="0" y="5.5" textAnchor="middle" className="c-caption">
            “The sky remembers every dream we dare to chase.”
          </text>
          <rect x="-238" y="-34" width="104" height="14" rx="4" fill="#7B4DFF" fillOpacity="0.85" />
          <text x="-231" y="-24" className="c-ov c-ov--xs">
            ✦ AUTO CAPTION · EN
          </text>
        </g>
        <text x="22" y="30" className="c-ov c-ov--dim">
          A007_C012 · 4096 × 1716
        </text>
        <circle cx={w - 74} cy="25.5" r="4" fill="#FF4F8B" />
        <text x={w - 64} y="30" className="c-ov c-ov--dim">
          HDR · PQ
        </text>
      </g>
    </svg>
  );
}

function Viewer() {
  const fw = 956;
  const fh = 400;
  return (
    <section className="c-viewer">
      <div className="c-viewer__head">
        <div className="c-tabs c-tabs--plain">
          <span className="is-active">Timeline Viewer</span>
          <span>Source</span>
        </div>
        <span className="c-viewer__clip">Aurora_Sky_4K.mov</span>
        <div className="c-viewer__badges">
          <span>4K</span>
          <span>HDR</span>
          <span>2.39:1</span>
          <span className="c-viewer__fit">
            Fit 74% <Icon name="chevronDown" size={10} opacity={0.6} />
          </span>
        </div>
      </div>
      <div className="c-viewer__stage">
        <div className="c-viewer__frame">
          <CinematicFrame w={fw} h={fh} />
        </div>
      </div>
      <div className="c-transport">
        <div className="c-transport__left">
          <span className="c-tc">01:01:24:12</span>
          <span className="c-tc c-tc--dim">/ 01:03:48:00</span>
        </div>
        <div className="c-transport__controls">
          <Icon name="prev" size={15} opacity={0.6} />
          <Icon name="back" size={15} opacity={0.6} />
          <span className="c-play">
            <svg width="14" height="14" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M3 1.5v9L10 6 3 1.5z" fill="#fff" />
            </svg>
          </span>
          <Icon name="fwd" size={15} opacity={0.6} />
          <Icon name="next" size={15} opacity={0.6} />
        </div>
        <div className="c-transport__right">
          <Icon name="volume" size={15} opacity={0.6} />
          <span className="c-mini-track">
            <span style={{ width: '68%' }} />
          </span>
          <span className="c-quality">Full</span>
          <Icon name="expand" size={14} opacity={0.6} />
        </div>
      </div>
    </section>
  );
}

/* ======================================================================= */
/* Inspector                                                               */
/* ======================================================================= */
function Slider({ label, value, pct, colors = ['#3D6BFF', '#7B4DFF'], kf }) {
  return (
    <div className="c-slider">
      <div className="c-slider__row">
        <span>{label}</span>
        <span className="c-slider__val">
          {kf && <Icon name="keyframe" size={9} color="#C4B5FD" fill />}
          {value}
        </span>
      </div>
      <div className="c-slider__track">
        <span className="c-slider__fill" style={{ width: `${pct * 100}%`, background: gradient(colors) }} />
        <span className="c-slider__knob" style={{ left: `${pct * 100}%` }} />
      </div>
    </div>
  );
}

function Toggle({ on = true }) {
  return <span className={`c-toggle ${on ? 'is-on' : ''}`} />;
}

function Inspector() {
  return (
    <aside className="c-panel c-inspector">
      <div className="c-panel__head c-panel__head--tabs">
        <div className="c-tabs c-tabs--underline">
          <span className="is-active">Video</span>
          <span>Audio</span>
          <span>Color</span>
          <span className="is-ai">✦ AI</span>
        </div>
      </div>

      <div className="c-insp-section">
        <div className="c-insp-title">
          <span>TRANSFORM</span>
          <Icon name="crop" size={12} opacity={0.45} />
        </div>
        <div className="c-fields">
          <span className="c-field">
            <i>X</i>
            <b>960.0</b>
          </span>
          <span className="c-field">
            <i>Y</i>
            <b>540.0</b>
          </span>
          <span className="c-field">
            <i>↻</i>
            <b>0.0°</b>
          </span>
        </div>
        <Slider label="Scale" value="112%" pct={0.62} kf />
        <Slider label="Opacity" value="100%" pct={1} colors={['#7B4DFF', '#E58BE0']} />
      </div>

      <div className="c-insp-section">
        <div className="c-insp-title">
          <span>COLOR</span>
          <span className="c-lut">LUT · Aurora Teal-Magenta</span>
        </div>
        <div className="c-wheels">
          {[
            ['Lift', 6, -7],
            ['Gamma', -8, 5],
            ['Gain', 10, 8],
          ].map(([l, dx, dy]) => (
            <div key={l} className="c-wheel-wrap">
              <div className="c-wheel">
                <span style={{ transform: `translate(${dx}px, ${dy}px)` }} />
              </div>
              <em>{l}</em>
            </div>
          ))}
        </div>
      </div>

      <div className="c-insp-section c-insp-section--ai">
        <div className="c-insp-title">
          <span className="c-ai-title">✦ ULTRA · AI TOOLS</span>
        </div>
        {[
          ['captions', 'Auto Captions', 'English · Cinematic style', true],
          ['eraser', 'Background Removal', 'Subject isolated', true],
          ['reframe', 'Smart Reframe', '9:16 · Track subject', true],
        ].map(([icon, t, s, on]) => (
          <div key={t} className="c-ai-row">
            <span className="c-ai-row__icon">
              <Icon name={icon} size={14} />
            </span>
            <span className="c-ai-row__text">
              <b>{t}</b>
              <em>{s}</em>
            </span>
            <Toggle on={on} />
          </div>
        ))}
        <div className="c-prompt">
          <Icon name="sparkle" size={13} color="#F6B0E6" />
          <span>Generate a 4s aurora time-lapse…</span>
          <span className="c-prompt__go">
            <Icon name="arrowRight" size={11} strokeWidth={2} />
          </span>
        </div>
      </div>
    </aside>
  );
}

/* ======================================================================= */
/* Timeline                                                                */
/* ======================================================================= */
const HEAD_W = 188;
const TL_W = 1864 - 2 - HEAD_W - 40; // window width − header − meters

const TRACKS = [
  { id: 'T1', name: 'Captions', y: 0, h: 24, c: '#F6B0E6', icon: 'captions' },
  { id: 'V3', name: 'Titles', y: 27, h: 26, c: '#C4B5FD', icon: 'title' },
  { id: 'V2', name: 'Overlays · FX', y: 56, h: 28, c: '#E58BE0', icon: 'wand' },
  { id: 'V1', name: 'Main Picture', y: 87, h: 52, c: '#7FA2FF', icon: 'film' },
  { id: 'A1', name: 'Dialogue', y: 142, h: 38, c: '#5BE0FF', icon: 'mic' },
  { id: 'A2', name: 'Score', y: 183, h: 38, c: '#A07BFF', icon: 'music' },
  { id: 'A3', name: 'SFX', y: 224, h: 28, c: '#FF8FC0', icon: 'volume' },
];

const px = (sec) => sec * 7.8; // timeline scale: 7.8 px / second

function Clip({ x, y, w, h, label, colors, selected, kind, children, badge }) {
  return (
    <div className={`c-clip c-clip--${kind || 'v'} ${selected ? 'is-selected' : ''}`} style={{ left: x, top: y, width: w, height: h, background: gradient(colors) }}>
      {children}
      <span className="c-clip__sheen" />
      <span className="c-clip__label">
        {badge && <i>{badge}</i>}
        {label}
      </span>
    </div>
  );
}

function Wave({ w, h, color, seed }) {
  return (
    <svg className="c-wave" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {waveBars(w, h, seed, { step: 2.6, bar: 1.4 }).map((b) => (
        <rect key={b.x} x={b.x} y={b.y} width={b.w} height={b.h} rx="0.7" fill={color} />
      ))}
    </svg>
  );
}

function Timeline() {
  const main = [
    [0, 26, 'Opening_Drone.mov', PAL.drone],
    [26.4, 30, 'Aurora_Sky_4K.mov', PAL.aurora],
    [56.8, 28, 'City_Night.mov', PAL.city],
    [85.2, 29, 'Portrait_Slowmo.mov', PAL.portrait],
    [114.6, 40, 'Ending_Sunset.mov', PAL.sunset],
    [155, 30, 'Ocean_Waves.mov', PAL.ocean],
  ];
  const playX = px(44);
  return (
    <section className="c-timeline">
      <div className="c-tl-bar">
        <div className="c-tl-tools">
          {['select', 'blade', 'ripple', 'lift'].map((t, i) => (
            <span key={t} className={i === 0 ? 'is-active' : ''}>
              <Icon name={t} size={14} opacity={i === 0 ? 0.95 : 0.55} />
            </span>
          ))}
          <span className="c-divider" />
          <span className="is-on">
            <Icon name="magnet" size={14} />
          </span>
          <span className="is-on">
            <Icon name="link" size={14} />
          </span>
          <span>
            <Icon name="marker" size={14} opacity={0.55} />
          </span>
          <span className="c-divider" />
          <span>
            <Icon name="undo" size={14} opacity={0.55} />
          </span>
          <span>
            <Icon name="redo" size={14} opacity={0.55} />
          </span>
        </div>
        <div className="c-tl-center">
          <span className="c-seqname">Aurora · Sequence 01</span>
          <span className="c-tl-tc">01:01:24:12</span>
        </div>
        <div className="c-tl-zoom">
          <Icon name="speed" size={13} opacity={0.55} />
          <span>1.0×</span>
          <span className="c-divider" />
          <span>−</span>
          <span className="c-mini-track c-mini-track--zoom">
            <span style={{ width: '58%' }} />
            <i style={{ left: '58%' }} />
          </span>
          <span>+</span>
        </div>
      </div>

      <div className="c-tl-body">
        <div className="c-tl-heads">
          <div className="c-tl-ruler-spacer">
            <span className="c-tl-tc-sm">24 fps · 4K</span>
          </div>
          {TRACKS.map((t) => (
            <div key={t.id} className="c-track-head" style={{ top: 26 + t.y, height: t.h }}>
              <span className="c-track-head__badge" style={{ color: t.c, background: rgba(t.c, 0.16), borderColor: rgba(t.c, 0.35) }}>
                {t.id}
              </span>
              <span className="c-track-head__name">{t.name}</span>
              <span className="c-track-head__btns">
                <i>M</i>
                <i>S</i>
                <Icon name="lock" size={11} opacity={0.35} strokeWidth={1.3} />
              </span>
            </div>
          ))}
        </div>

        <div className="c-tl-lanes" style={{ width: TL_W }}>
          <div className="c-ruler">
            <svg width={TL_W} height="24" aria-hidden="true">
              {Array.from({ length: Math.floor(TL_W / 15.6) + 1 }, (_, i) => {
                const x = i * 15.6;
                const big = i % 5 === 0;
                return <rect key={i} x={x} y={big ? 10 : 16} width="1" height={big ? 14 : 8} fill="#fff" fillOpacity={big ? 0.32 : 0.13} />;
              })}
            </svg>
            {Array.from({ length: Math.ceil(TL_W / 78) }, (_, i) => {
              const s = 60 + i * 10;
              return (
                <span key={i} style={{ left: i * 78 + 4 }}>
                  01:{String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}:00
                </span>
              );
            })}
            <span className="c-ruler__marker" style={{ left: px(84) }} />
            <span className="c-ruler__marker c-ruler__marker--b" style={{ left: px(128) }} />
          </div>

          <div className="c-lanes">
            {TRACKS.map((t) => (
              <div key={t.id} className="c-lane" style={{ top: t.y, height: t.h }} />
            ))}

            {/* T1 — AI captions */}
            {[
              [6, 18, 'The sky remembers…'],
              [26, 16, 'every dream we dare…'],
              [44, 14, 'to chase.'],
              [86, 20, 'Light finds a way.'],
              [118, 22, 'Unleash your creativity.'],
            ].map(([s, d, l]) => (
              <Clip key={l} x={px(s)} y={TRACKS[0].y + 2} w={px(d)} h={20} label={l} colors={['#6B2A8C', '#9A3FB0']} kind="cap" badge="CC" />
            ))}

            {/* V3 — titles */}
            <Clip x={px(30)} y={TRACKS[1].y + 2} w={px(28)} h={22} label="T  AURORA — Main Title" colors={['#8A7BFF', '#C4B5FD']} kind="title">
              <span className="c-kf" style={{ left: px(28) * 0.72 }} />
              <span className="c-kf" style={{ left: px(28) - 16 }} />
            </Clip>
            <Clip x={px(118)} y={TRACKS[1].y + 2} w={px(24)} h={22} label="T  Lower Third — Director" colors={['#7B4DFF', '#B9A8FF']} kind="title" />

            {/* V2 — overlays / fx */}
            <Clip x={px(14)} y={TRACKS[2].y + 2} w={px(26)} h={24} label="✦  Light Leak 04" colors={['#E255C8', '#FFB38A']} />
            <Clip x={px(66)} y={TRACKS[2].y + 2} w={px(40)} h={24} label="✦  Particles — Stardust" colors={['#7B4DFF', '#E58BE0']}>
              <span className="c-mask-badge">
                <Icon name="mask" size={10} /> Mask
              </span>
            </Clip>
            <Clip x={px(150)} y={TRACKS[2].y + 2} w={px(26)} h={24} label="✦  Lens Flare" colors={['#3D6BFF', '#C44BD8']} />

            {/* V1 — main picture with filmstrip */}
            {main.map(([s, d, label, pal], i) => (
              <div key={label}>
                {i > 0 && <span className="c-transition" style={{ left: px(s) - 9, top: TRACKS[3].y + 4 }} title="Cross dissolve" />}
                <Clip x={px(s)} y={TRACKS[3].y + 2} w={px(d) - 3} h={48} label={label} colors={[pal[0], pal[1], pal[0]]} selected={i === 1}>
                  <span className="c-filmstrip">
                    {Array.from({ length: Math.ceil((px(d) - 3) / 46) }, (_, k) => (
                      <svg key={k} viewBox="0 0 44 26" width="44" height="26" aria-hidden="true">
                        <SceneG w={44} h={26} pal={pal} stars={4} sunX={0.3 + ((k * 0.17) % 0.5)} />
                      </svg>
                    ))}
                  </span>
                  {i === 1 && (
                    <span className="c-speed">
                      <Icon name="speed" size={9} /> 50%
                    </span>
                  )}
                </Clip>
              </div>
            ))}

            {/* Audio */}
            <Clip x={px(0)} y={TRACKS[4].y + 2} w={px(54)} h={34} label="Dialogue_Take3.wav" colors={['#0E3A6B', '#1C4FA8']} kind="a">
              <Wave w={px(54)} h={20} color="#7FE0FF" seed={1} />
            </Clip>
            <Clip x={px(62)} y={TRACKS[4].y + 2} w={px(58)} h={34} label="Dialogue_Take5.wav" colors={['#0E3A6B', '#1C4FA8']} kind="a">
              <Wave w={px(58)} h={20} color="#7FE0FF" seed={3} />
            </Clip>
            <Clip x={px(0)} y={TRACKS[5].y + 2} w={TL_W - 2} h={34} label="Aurora_Score_Final.wav" colors={['#2A1460', '#4A2AA8', '#2A1460']} kind="a">
              <Wave w={TL_W - 2} h={20} color="#C4B5FD" seed={2} />
              <svg className="c-vol" width={TL_W - 2} height="34" aria-hidden="true">
                <path d={`M${px(28)} 17 L${px(40)} 17 L${px(46)} 25 L${px(110)} 25 L${px(116)} 16 L${TL_W} 16`} stroke="#FFE08A" strokeWidth="1.2" fill="none" strokeOpacity="0.85" />
                {[
                  [px(40), 17],
                  [px(46), 25],
                  [px(110), 25],
                  [px(116), 16],
                ].map(([x, y], i) => (
                  <circle key={i} cx={x} cy={y} r="2.4" fill="#FFE08A" />
                ))}
              </svg>
            </Clip>
            {[
              [10, 9, 'Whoosh'],
              [42, 12, 'Rise'],
              [84, 8, 'Hit'],
              [116, 11, 'Shimmer'],
              [150, 10, 'Swell'],
            ].map(([s, d, l], i) => (
              <Clip key={l} x={px(s)} y={TRACKS[6].y + 2} w={px(d)} h={24} label={`♪ ${l}`} colors={['#6B1A5A', '#C44BD8']} kind="a">
                <Wave w={px(d)} h={12} color="#FFC0E0" seed={i + 5} />
              </Clip>
            ))}

            <div className="c-playhead" style={{ left: playX }}>
              <span className="c-playhead__line" />
            </div>
          </div>
          <div className="c-playhead-handle" style={{ left: playX - 7 }}>
            <svg width="15" height="18" viewBox="0 0 14 16" aria-hidden="true">
              <path d="M1 2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v7l-6 7-6-7V2z" fill="#FF7FC8" />
            </svg>
          </div>
        </div>

        <div className="c-meters" aria-hidden="true">
          {[0.78, 0.66].map((v, i) => (
            <span key={i} className="c-meter">
              <span style={{ height: `${v * 100}%` }} />
            </span>
          ))}
          <em>−6</em>
        </div>
      </div>
    </section>
  );
}

/* ======================================================================= */
/* Root                                                                    */
/* ======================================================================= */
export default function ConceptEditor() {
  return (
    <div className="c-canvas">
      <div className="c-wallpaper" aria-hidden="true">
        <span className="c-wp-glow c-wp-glow--a" />
        <span className="c-wp-glow c-wp-glow--b" />
        <span className="c-wp-glow c-wp-glow--c" />
      </div>
      <div className="c-window">
        <Toolbar />
        <EditionStrip />
        <div className="c-workspace">
          <ToolRail />
          <MediaLibrary />
          <Viewer />
          <Inspector />
        </div>
        <Timeline />
      </div>
    </div>
  );
}
