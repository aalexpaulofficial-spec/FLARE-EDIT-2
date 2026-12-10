import Lighting from '../Lighting.jsx';
import Icon from '../Icon.jsx';
import HeroShot from './HeroShot.jsx';
import { scrollToId } from '../../lib/scroll.js';
import { useToast } from '../Toast.jsx';
import './Hero.css';

// Figma "Section 01 — Hero Landing" (1920 × 1080) lighting.
const GLOWS = [
  { box: [-420, -520, 1500, 1200], stops: [[0, '#2F5BFF', 0.55], [0.45, '#1C2FA8', 0.22], [1, '#0A1030', 0]], className: 'drift-a' },
  { box: [900, -560, 1500, 1150], stops: [[0, '#7B4DFF', 0.5], [0.5, '#4A2AA8', 0.18], [1, '#1A0F40', 0]], className: 'drift-b' },
  { box: [1240, 260, 1100, 900], stops: [[0, '#E255C8', 0.28], [0.5, '#8A2E9E', 0.1], [1, '#2A0A30', 0]] },
  { box: [160, 520, 1600, 900], stops: [[0, '#2A3BFF', 0.38], [0.4, '#3A1FA0', 0.2], [1, '#05061A', 0]] },
  { box: [560, 300, 800, 420], stops: [[0, '#C4B5FD', 0.22], [1, '#C4B5FD', 0]] },
  { box: [-40, 380, 2000, 760], stops: [[0, '#5B5BFF', 0.42], [0.4, '#7B4DFF', 0.2], [0.7, '#C44BD8', 0.07], [1, '#04050C', 0]] },
];
const BEAMS = [
  { x: 620, rotate: -18 },
  { x: 1180, rotate: 16, opacity: 0.8 },
];

export default function Hero() {
  const toast = useToast();

  const enter = () => {
    toast('Opening FLARE EDIT…', 'Start free — FLARE AI tools are included with ULTRA (from $6.99 a month).');
    window.location.href = '/editor.html';
  };

  return (
    <section className="section hero" id="top" aria-labelledby="hero-title">
      <Lighting design={[1920, 1080]} glows={GLOWS} beams={BEAMS} />

      {/* deep navy ambient glow behind the headline */}
      <div className="hero__aura" aria-hidden="true" />

      <div className="hero__copy">
        <div className="hero__pill hero-in" style={{ '--i': 0 }}>
          <span className="hero__badge">NEW</span>
          <span className="hero__chip-text">Introducing FLARE EDIT by FLAMESONE</span>
        </div>

        {/* word-by-word entrance: each word rises in on its own beat */}
        <h1 id="hero-title" className="hero__title" aria-label="Unleash Your Creativity.">
          <span className="hero__line" aria-hidden="true">
            <span className="hero__word" style={{ '--w': 0 }}>Unleash</span> <span className="hero__word" style={{ '--w': 1 }}>Your</span>
          </span>{' '}
          <em className="hero__word hero__accent" style={{ '--w': 2 }} aria-hidden="true">
            Creativity.
          </em>
        </h1>

        <p className="lede hero__lede hero-in" style={{ '--i': 3 }}>
          A powerful video editing studio designed to turn your imagination into extraordinary videos.
        </p>

        <div className="hero__ctas hero-in" style={{ '--i': 4 }}>
          <button className="btn btn--primary btn--lg" onClick={enter}>
            Enter FLARE EDIT
            <Icon name="arrowRight" size={18} strokeWidth={1.8} className="arrow" />
          </button>
          <button className="btn btn--glass btn--lg" onClick={() => scrollToId('versions')}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <circle cx="9" cy="9" r="8" stroke="#fff" strokeOpacity="0.5" strokeWidth="1.2" />
              <path d="M7.4 5.9v6.2L12 9 7.4 5.9z" fill="#fff" />
            </svg>
            Explore Versions
          </button>
        </div>
      </div>

      <HeroShot />

      <div className="hero__fade" aria-hidden="true" />
      <div className="hero__vignette hero__vignette--l" aria-hidden="true" />
      <div className="hero__vignette hero__vignette--r" aria-hidden="true" />
    </section>
  );
}
