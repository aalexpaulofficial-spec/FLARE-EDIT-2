/**
 * Static, decorative mock-ups of the FLARE EDIT interface used on the landing page
 * (player, filters, adjustment panel with histogram, timeline). Pure HTML/CSS/SVG — no screenshots.
 * Photos: Unsplash License — see public/landing/CREDITS.txt.
 */
import './mock.css';

const PORTRAIT = '/landing/portrait-leather.jpg';
const PLAYER = '/landing/hero-portrait.jpg';
const STRIP = '/landing/lifestyle-blazer.jpg';

const Ico = ({ d, size = 12 }) => (
  <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);
const P = {
  plus: 'M8 3v10M3 8h10',
  layers: 'M8 2 2 5l6 3 6-3-6-3ZM2 8l6 3 6-3M2 11l6 3 6-3',
  spark: 'M8 2v3M8 11v3M2 8h3M11 8h3M4 4l2 2M10 10l2 2M12 4l-2 2M4 12l2-2',
  folder: 'M2 4.5h4l1.5 1.5H14v7H2z',
  music: 'M6 12V4l7-1.5V10M6 12a1.6 1.6 0 1 1-3.2 0A1.6 1.6 0 0 1 6 12Zm7-2a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0Z',
  crop: 'M4 1.5V12h10.5M1.5 4H12v10.5',
  split: 'M2 3h12v10H2zM8 3v10',
  wand: 'M3 13 11 5M10 2.5v2M13.5 6h-2M12.5 3.5l-1.2 1.2',
  user: 'M8 8a2.6 2.6 0 1 0 0-5.2A2.6 2.6 0 0 0 8 8Zm-4.6 5.6C4 11.2 5.8 10 8 10s4 1.2 4.6 3.6',
  share: 'M8 2v8M5 5l3-3 3 3M3 9v4.5h10V9',
  export: 'M3 3.5h10v9H3zM8 6v4M6 8l2 2 2-2',
  play: 'M5 3.5v9l7-4.5z',
  pause: 'M5 3.5v9M11 3.5v9',
  stop: 'M4 4h8v8H4z',
  filter: 'M2 3h12l-4.5 5.5V13l-3-1.5v-3Z',
  sliders: 'M3 4h6M11 4h2M3 8h2M7 8h6M3 12h8M9 2.5v3M5 6.5v3M11 10.5v3',
  cut: 'M4 4a1.5 1.5 0 1 0 0 .1M4 12a1.5 1.5 0 1 0 0 .1M5.2 5 13 12M5.2 11 13 4',
  trash: 'M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.7 8.5h5.6l.7-8.5',
  undo: 'M4 6h6a3 3 0 0 1 0 6H6M4 6l2.5-2.5M4 6l2.5 2.5',
  redo: 'M12 6H6a3 3 0 0 0 0 6h4M12 6 9.5 3.5M12 6 9.5 8.5',
  loop: 'M3 7a4 4 0 0 1 7-2.6L12 6M13 9a4 4 0 0 1-7 2.6L4 10M12 3v3H9M4 13v-3h3',
  lock: 'M4 7h8v6H4zM5.5 7V5a2.5 2.5 0 0 1 5 0v2',
  eye: 'M1.8 8S4.2 3.8 8 3.8 14.2 8 14.2 8 11.8 12.2 8 12.2 1.8 8 1.8 8Z',
  vol: 'M2.5 6h2.5L8.5 3v10L5 10H2.5zM11 5.5a3.5 3.5 0 0 1 0 5',
  film: 'M2 3h12v10H2zM5 3v10M11 3v10M2 6h3M2 10h3M11 6h3M11 10h3',
  expand: 'M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10',
};

export function Toggle({ on = true }) {
  return <span className={`mk-toggle ${on ? 'is-on' : ''}`} aria-hidden="true" />;
}

/** Layered histogram (blue / teal / green / red) like a colour panel. */
export function Histogram() {
  return (
    <svg className="mk-hist" viewBox="0 0 200 80" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 80 L0 74 C8 70 12 30 18 10 C22 2 26 30 30 46 C36 60 42 40 50 44 C60 50 66 58 80 60 C100 64 120 66 150 70 C170 72 186 74 200 76 L200 80Z" fill="#2c6fd6" opacity="0.85" />
      <path d="M0 80 L0 78 C12 76 18 50 26 34 C32 24 38 40 46 48 C56 56 64 46 76 52 C96 60 118 64 140 68 C160 70 180 72 200 74 L200 80Z" fill="#33c7b0" opacity="0.85" />
      <path d="M0 80 L0 79 C30 78 60 74 90 66 C110 62 124 58 140 62 C156 66 170 70 184 66 C190 60 194 30 198 12 L200 80Z" fill="#c0504d" opacity="0.75" />
    </svg>
  );
}

const Slider = ({ v, grad }) => <span className={`mk-slider ${grad ? 'mk-slider--grad' : ''}`} style={{ '--v': v, '--g': grad }} />;

export function AdjustPanel({ tabs = ['Basic', 'HSL', 'Curves', 'Color Wheel'], compact = false }) {
  return (
    <div className={`mk-panel mk-adjust ${compact ? 'is-compact' : ''}`}>
      <div className="mk-panel__head">
        <span>
          <Ico d={P.sliders} /> Adjustment
        </span>
        <Toggle />
      </div>
      <div className="mk-tabs">
        {tabs.map((t, i) => (
          <span key={t} className={i === 0 ? 'is-on' : ''}>
            {t}
          </span>
        ))}
      </div>
      <div className="mk-histbox">
        <small>Histogram</small>
        <Histogram />
      </div>
      <div className="mk-panel__head mk-panel__head--sub">
        <span>LUT</span>
        <Toggle />
      </div>
      <div className="mk-row">
        <small>Name</small>
        <span className="mk-select">None</span>
      </div>
      <div className="mk-row">
        <small>Intensity</small>
        <Slider v="62%" />
      </div>
      {!compact && (
        <>
          <div className="mk-row">
            <small>Protect skin tone</small>
            <Toggle />
          </div>
          <div className="mk-panel__head mk-panel__head--sub">
            <span>Adjust</span>
            <Toggle />
          </div>
          <div className="mk-sub">Color</div>
          {[
            ['Temp', '58%', 'linear-gradient(90deg,#3b82f6,#e5e7eb,#f59e0b)'],
            ['Tint', '46%', 'linear-gradient(90deg,#22c55e,#e5e7eb,#d946ef)'],
            ['Saturation', '52%', 'linear-gradient(90deg,#888,#3fd0b8,#2f6bff)'],
          ].map(([n, v, g]) => (
            <div className="mk-row" key={n}>
              <small>{n}</small>
              <Slider v={v} grad={g} />
            </div>
          ))}
          <div className="mk-sub">Lightness</div>
          {[
            ['Exposure', '50%'],
            ['Contrast', '56%'],
            ['Highlight', '44%'],
            ['Shadow', '50%'],
          ].map(([n, v]) => (
            <div className="mk-row" key={n}>
              <small>{n}</small>
              <Slider v={v} grad="linear-gradient(90deg,#2a2a2a,#3a3a3a)" />
            </div>
          ))}
        </>
      )}
    </div>
  );
}

export function FiltersPanel() {
  const looks = [
    ['Default', 'none'],
    ['Film', 'grayscale(1) contrast(1.15)'],
    ['Enhance', 'saturate(1.35) contrast(1.08)'],
    ['Clear', 'brightness(1.12) saturate(0.85)'],
    ['Vivid', 'saturate(1.7) hue-rotate(-8deg)'],
  ];
  return (
    <div className="mk-panel mk-filters">
      <div className="mk-panel__head">
        <span>
          <Ico d={P.filter} /> Filters
        </span>
        <Toggle />
      </div>
      <div className="mk-looks">
        {looks.map(([n, f], i) => (
          <figure key={n} className={i === 0 ? 'is-on' : ''}>
            <span style={{ backgroundImage: `url(${PORTRAIT})`, filter: f }} />
            <figcaption>{n}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

function Frames({ src, n = 9 }) {
  return (
    <div className="mk-frames">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} style={{ backgroundImage: `url(${src})`, backgroundPosition: `${(i * 37) % 100}% 40%` }} />
      ))}
    </div>
  );
}

function Wave() {
  return (
    <svg className="mk-wave" viewBox="0 0 300 30" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: 100 }, (_, i) => {
        const h = 3 + Math.abs(Math.sin(i * 0.7) * 10 + Math.sin(i * 0.23) * 9);
        return <rect key={i} x={i * 3} y={30 - h} width="1.8" height={h} />;
      })}
    </svg>
  );
}

function Clip({ label, kind = 'video', time, src, style, n }) {
  return (
    <div className={`mk-clip mk-clip--${kind}`} style={style}>
      <span className="mk-tag">
        <Ico d={kind === 'audio' ? P.music : P.film} size={9} />
        {label}
        <Ico d={P.lock} size={8} />
        <Ico d={P.eye} size={8} />
        <Ico d={P.vol} size={8} />
      </span>
      <div className="mk-clip__body">
        <em>{time}</em>
        {kind === 'audio' ? <Wave /> : <Frames src={src} n={n} />}
      </div>
    </div>
  );
}

const RULER = ['00:00', '00:05', '00:10', '00:15', '00:20', '00:25', '00:30'];

export function TimelineMock({ rows = 'full' }) {
  return (
    <div className={`mk-timeline mk-timeline--${rows}`}>
      <div className="mk-tools">
        {[P.undo, P.redo, P.cut, P.trash, P.layers, P.wand, P.loop, P.split, P.crop].map((d, i) => (
          <span key={i}>
            <Ico d={d} />
          </span>
        ))}
      </div>
      <div className="mk-ruler">
        {(rows === 'full' ? RULER : RULER.slice(0, 4)).map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <i className="mk-playhead" />
      <div className="mk-lane">
        <Clip label="video.mp4" time="00:00:00:20" src={PLAYER} style={{ width: rows === 'full' ? '62%' : '100%' }} />
        {rows === 'full' && <Clip label="video.mp4" time="00:00:40:12" src={STRIP} n={6} style={{ width: '36%' }} />}
      </div>
      {rows === 'full' && (
        <div className="mk-lane">
          <Clip label="video.mp4" time="00:00:40:12" src={STRIP} style={{ marginLeft: '8%', width: '70%' }} />
        </div>
      )}
      <div className="mk-lane">
        <Clip label="song.mp3" kind="audio" time="00:00:00:20" style={{ marginLeft: rows === 'full' ? '14%' : 0, width: rows === 'full' ? '70%' : '100%' }} />
      </div>
    </div>
  );
}

/** The full editor window used in the hero and the feature showcase. */
export function EditorMock() {
  return (
    <div className="mk-editor">
      <div className="mk-rail">
        {[P.plus, P.layers, P.spark, P.folder, P.music, P.crop, P.split, P.wand].map((d, i) => (
          <span key={i} className={i === 0 ? 'is-on' : ''}>
            <Ico d={d} size={13} />
          </span>
        ))}
      </div>
      <div className="mk-main">
        <div className="mk-top">
          <b>FLARE EDIT</b>
          <span className="mk-chip">
            <Ico d={P.wand} size={10} /> Try FLARE AI
          </span>
          <span className="mk-top__right">
            <span className="mk-btn">
              <Ico d={P.user} size={10} /> creator
            </span>
            <span className="mk-btn">
              <Ico d={P.share} size={10} /> Share
            </span>
            <span className="mk-btn">
              <Ico d={P.export} size={10} /> Export Video
            </span>
          </span>
        </div>
        <div className="mk-player">
          <div className="mk-player__bar">
            <Ico d={P.play} size={9} /> Player
          </div>
          <div className="mk-player__frame" style={{ backgroundImage: `url(${PLAYER})` }} />
          <div className="mk-controls">
            <Ico d={P.play} size={10} />
            <Ico d={P.pause} size={10} />
            <Ico d={P.stop} size={10} />
            <Slider v="22%" />
            <span className="mk-time">00:00:00:20</span>
            <span className="mk-time mk-time--dim">00:40:32</span>
            <span className="mk-btn">Ratio</span>
            <Ico d={P.expand} size={10} />
          </div>
        </div>
        <div className="mk-edtl">
          <TimelineMock rows="full" />
        </div>
      </div>
      <div className="mk-side">
        <div className="mk-tabs mk-tabs--top">
          {['Video', 'Tracking', 'Remove BG', 'Mask'].map((t, i) => (
            <span key={t} className={i === 0 ? 'is-on' : ''}>
              {t}
            </span>
          ))}
        </div>
        <FiltersPanel />
        <AdjustPanel />
      </div>
    </div>
  );
}
