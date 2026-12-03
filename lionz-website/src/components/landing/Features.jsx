import Reveal from '../Reveal.jsx';
import { TimelineMock, Histogram } from './Mock.jsx';

/**
 * Landing "Features" bento — reference design language: neutral cards, light type,
 * each card carries a small FLARE EDIT UI mock-up or photo composition.
 * Photos: Unsplash License — see public/landing/CREDITS.txt.
 */
const PLAYER = '/landing/portrait-blazer.jpg';
const PORTRAIT = '/landing/portrait-leather.jpg';
const STRIP = '/landing/lifestyle-blazer.jpg';

function EffectsVisual() {
  return (
    <div className="fx-compare">
      <div className="fx-compare__img" style={{ backgroundImage: `url(${PLAYER})` }} />
      <div className="fx-compare__img fx-compare__img--before" style={{ backgroundImage: `url(${PLAYER})` }} />
      <span className="fx-compare__handle" />
      <span className="fx-pill fx-pill--l">Original</span>
      <span className="fx-pill fx-pill--r">Vivid</span>
      <div className="fx-looks">
        {[
          ['Default', 'none'],
          ['Film', 'grayscale(1) contrast(1.15)'],
          ['Enhance', 'saturate(1.35) contrast(1.08)'],
          ['Vivid', 'saturate(1.7)'],
        ].map(([n, f], i) => (
          <figure key={n} className={i === 3 ? 'is-on' : ''}>
            <span style={{ backgroundImage: `url(${PORTRAIT})`, filter: f }} />
            <figcaption>{n}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

function TransitionsVisual() {
  return (
    <div className="fx-trans">
      <div className="fx-trans__clips">
        <span style={{ backgroundImage: `url(${PLAYER})` }} />
        <i className="fx-trans__mark">
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M3 3l10 10M13 3 3 13" />
          </svg>
        </i>
        <span style={{ backgroundImage: `url(${STRIP})` }} />
      </div>
      <div className="fx-trans__chip">Cross dissolve · 0.8s</div>
      <div className="fx-trans__curve">
        <svg viewBox="0 0 200 40" preserveAspectRatio="none">
          <path d="M0 36 C 70 36, 130 4, 200 4" fill="none" stroke="var(--acc)" strokeWidth="2" />
        </svg>
      </div>
    </div>
  );
}

function SplitVisual() {
  const tiles = [
    [PLAYER, '50% 35%', 'none'],
    [PORTRAIT, '48% 50%', 'none'],
    [STRIP, '50% 40%', 'none'],
    [PLAYER, '30% 60%', 'grayscale(1) contrast(1.1)'],
  ];
  return (
    <div className="fx-split">
      {tiles.map(([src, pos, f], i) => (
        <span key={i} className={i === 1 ? 'is-on' : ''} style={{ backgroundImage: `url(${src})`, backgroundPosition: pos, filter: f }} />
      ))}
    </div>
  );
}

function AudioVisual() {
  return (
    <div className="fx-audio">
      <div className="fx-audio__head">
        <span>song.mp3</span>
        <small>48 kHz · Stereo</small>
      </div>
      <svg className="fx-audio__wave" viewBox="0 0 240 60" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 80 }, (_, i) => {
          const h = 6 + Math.abs(Math.sin(i * 0.55) * 22 + Math.sin(i * 0.17) * 16);
          return <rect key={i} x={i * 3} y={30 - h / 2} width="1.8" height={h} rx="0.9" />;
        })}
      </svg>
      <div className="fx-audio__meters">
        {['Volume', 'Fade in', 'Noise'].map((n, i) => (
          <div key={n}>
            <small>{n}</small>
            <span className="mk-slider" style={{ '--v': ['72%', '35%', '58%'][i] }} />
          </div>
        ))}
      </div>
    </div>
  );
}

function TitlesVisual() {
  return (
    <div className="fx-titles" style={{ backgroundImage: `url(${STRIP})` }}>
      <span className="fx-titles__text">Your Story</span>
      <div className="fx-titles__keys">
        <i />
        <span style={{ left: '12%' }} />
        <span style={{ left: '44%' }} className="is-on" />
        <span style={{ left: '78%' }} />
      </div>
    </div>
  );
}

function ColorVisual() {
  return (
    <div className="fx-color">
      <div className="fx-color__hist">
        <small>Histogram</small>
        <Histogram />
      </div>
      {[
        ['Temp', '60%', 'linear-gradient(90deg,#3b82f6,#e5e7eb,#f59e0b)'],
        ['Tint', '44%', 'linear-gradient(90deg,#22c55e,#e5e7eb,#d946ef)'],
        ['Saturation', '66%', 'linear-gradient(90deg,#777,#3fd0b8,#2f6bff)'],
      ].map(([n, v, g]) => (
        <div className="mk-row" key={n}>
          <small>{n}</small>
          <span className="mk-slider mk-slider--grad" style={{ '--v': v, '--g': g }} />
        </div>
      ))}
    </div>
  );
}

function AIVisual() {
  return (
    <div className="fx-ai" style={{ backgroundImage: `url(${PORTRAIT})` }}>
      <span className="fx-ai__box">
        <em>Subject · 98%</em>
      </span>
      <div className="fx-ai__prompt">
        <span className="mk-chip">✦ FLARE AI</span>
        <span>Remove background, reframe to 9:16</span>
        <b>→</b>
      </div>
    </div>
  );
}

const CARDS = [
  { id: 'video', wide: true, title: 'Video Editing', text: 'A multi-track timeline with frame-accurate trimming, splitting and snapping — full creative control over every cut.', visual: <TimelineMock rows="full" /> },
  { id: 'effects', title: 'Effects & Filters', text: 'One-tap looks and powerful effects that transform ordinary footage.', visual: <EffectsVisual /> },
  { id: 'transitions', title: 'Transitions', text: 'Smooth, cinematic scene changes with adjustable timing and easing.', visual: <TransitionsVisual /> },
  { id: 'split', title: 'Split Screen', text: 'Arrange multiple clips into creative multi-frame layouts.', visual: <SplitVisual /> },
  { id: 'audio', title: 'Audio Studio', text: 'Edit, balance and clean up your sound right on the timeline.', visual: <AudioVisual /> },
  { id: 'titles', title: 'Titles & Animation', text: 'Animated text and titles with keyframes that bring every scene to life.', visual: <TitlesVisual /> },
  { id: 'color', title: 'Color Grading', text: 'Histogram, LUTs and fine colour controls for your own cinematic style.', visual: <ColorVisual /> },
  { id: 'ai', title: 'AI Creative Tools', text: 'FLARE AI removes backgrounds, reframes and captions so you can create faster.', visual: <AIVisual /> },
];

export default function Features() {
  return (
    <section className="lp-sec lp-features" id="tools" aria-labelledby="lp-features-title">
      <div className="lp-wrap">
        <Reveal as="header" className="lp-head lp-head--split">
          <h2 id="lp-features-title" className="lp-h2">
            Every tool you need,
            <br />
            <span className="lp-mute">in one creative studio</span>
          </h2>
          <p className="lp-p">From precise cuts to cinematic colour and AI-powered edits, FLARE EDIT brings your entire workflow together.</p>
        </Reveal>

        <div className="lp-fgrid" id="features">
          {CARDS.map((c, i) => (
            <Reveal key={c.id} className={`lp-fcard ${c.wide ? 'is-wide' : ''}`} delay={(i % 3) * 90}>
              <div className="lp-fcard__visual">{c.visual}</div>
              <div className="lp-fcard__text">
                <h3>{c.title}</h3>
                <p>{c.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
