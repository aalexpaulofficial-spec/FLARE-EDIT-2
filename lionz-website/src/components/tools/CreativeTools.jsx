import Lighting from '../Lighting.jsx';
import Reveal from '../Reveal.jsx';
import Icon from '../Icon.jsx';
import FinalCTA from './FinalCTA.jsx';
import { PREVIEWS } from './FeaturePreviews.jsx';
import { FEATURES } from '../../data/features.js';
import { gradient, rgba } from '../../lib/color.js';
import './CreativeTools.css';

// Figma "Section 03 — Creative Tools & Final CTA" (1920 × 1805) lighting.
const GLOWS = [
  { box: [-500, -200, 1400, 1100], stops: [[0, '#2F5BFF', 0.24], [0.5, '#1C2FA8', 0.08], [1, '#04050C', 0]] },
  { box: [1100, 0, 1300, 1000], stops: [[0, '#7B4DFF', 0.26], [0.5, '#3A1FA0', 0.08], [1, '#04050C', 0]] },
  { box: [300, 1050, 1320, 900], stops: [[0, '#5B3BFF', 0.3], [0.5, '#3A1FA0', 0.1], [1, '#04050C', 0]] },
];

function FeatureCard({ feature: f }) {
  const Preview = PREVIEWS[f.id];
  const last = f.colors[f.colors.length - 1];
  const mid = f.colors[Math.floor(f.colors.length / 2)];
  return (
    <article
      className="fcard"
      style={{
        '--border': `linear-gradient(135deg, ${rgba(f.colors[0], 0.45)}, ${rgba(last, 0.22)} 50%, rgba(255,255,255,0.05))`,
        '--border-hover': `linear-gradient(135deg, ${rgba(f.colors[0], 0.9)}, ${rgba(last, 0.55)} 50%, rgba(255,255,255,0.1))`,
        '--glow': rgba(mid, 0.14),
        '--glow-hover': rgba(mid, 0.42),
      }}
    >
      <span className="fcard__border" aria-hidden="true" />
      <span className="fcard__border fcard__border--hover" aria-hidden="true" />
      <div className="fcard__preview">
        <Preview />
        <span className="fcard__sheen" aria-hidden="true" />
      </div>
      <div className="fcard__text">
        <h3 className="fcard__title">
          <span className="fcard__emblem" style={{ background: gradient(f.colors, '135deg'), boxShadow: `0 4px 14px -2px ${rgba(mid, 0.5)}, inset 0 1px 0 rgba(255,255,255,0.35)` }}>
            <Icon name={f.icon} size={16} />
          </span>
          {f.title}
        </h3>
        <p className="fcard__desc">{f.description}</p>
      </div>
    </article>
  );
}

export default function CreativeTools({ showCta = true }) {
  return (
    <section className="section tools" id="tools" aria-labelledby="tools-title">
      <Lighting design={[1920, 1805]} glows={GLOWS} seam />

      <div className="container">
        <header className="section-head">
          <Reveal className="chip">
            <Icon name="sparkle" size={14} color="#C4B5FD" strokeWidth={1.5} />
            CREATIVE TOOLS
          </Reveal>
          <Reveal as="h2" id="tools-title" className="display section-title" delay={80}>
            Everything You Need to <em>Create.</em>
          </Reveal>
          <Reveal as="p" className="lede tools__lede" delay={160}>
            From precision editing to cinematic effects, FLARE EDIT brings your creative workflow together in one powerful studio.
          </Reveal>
        </header>

        <div className="tools__grid" id="features">
          {FEATURES.map((f, i) => (
            <Reveal key={f.id} className="tools__cell" delay={(i % 4) * 90 + Math.floor(i / 4) * 60}>
              <FeatureCard feature={f} />
            </Reveal>
          ))}
        </div>

        {showCta && <FinalCTA />}
      </div>
    </section>
  );
}
