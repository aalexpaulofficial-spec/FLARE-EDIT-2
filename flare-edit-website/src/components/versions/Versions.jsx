import Lighting from '../Lighting.jsx';
import Reveal from '../Reveal.jsx';
import Icon from '../Icon.jsx';
import VersionCard from './VersionCard.jsx';
import { VERSIONS, versionName } from '../../data/versions.js';
import { gradient, rgba } from '../../lib/color.js';
import './Versions.css';

// Figma "Section 02 — FLARE EDIT Versions" (1920 × 1080) lighting.
const GLOWS = [
  { box: [360, -520, 1200, 900], stops: [[0, '#7B4DFF', 0.34], [0.5, '#3A1FA0', 0.12], [1, '#04050C', 0]] },
  { box: [-520, 300, 1300, 1100], stops: [[0, '#2F5BFF', 0.3], [0.5, '#1C2FA8', 0.1], [1, '#04050C', 0]] },
  { box: [1180, 280, 1200, 1100], stops: [[0, '#C44BD8', 0.3], [0.5, '#7B2A9E', 0.1], [1, '#04050C', 0]] },
  { box: [260, 640, 1400, 800], stops: [[0, '#2A3BFF', 0.18], [1, '#04050C', 0]] },
];

function ProgressionRail() {
  return (
    <Reveal className="rail" delay={150} aria-label="Edition progression: FLARE EDIT, FLARE EDIT PLUS, FLARE EDIT PRO, FLARE EDIT ULTRA">
      <span className="rail__line" aria-hidden="true" />
      {VERSIONS.map((v, i) => (
        <div className="rail__cell" key={v.id}>
          <span
            className={`rail__stop ${v.featured ? 'rail__stop--featured' : ''}`}
            style={{
              background: `${gradient(v.colors, '90deg', 0.14)}, rgba(10,12,26,0.92)`,
              '--rail-border': gradient(v.colors, '90deg', 0.75),
              boxShadow: `0 0 18px ${rgba(v.colors[v.colors.length - 1], v.featured ? 0.6 : 0.3)}`,
            }}
          >
            <span className="rail__dot" style={{ background: gradient(v.colors, '135deg'), boxShadow: `0 0 6px ${v.colors[0]}` }} />
            {versionName(v)}
          </span>
          {i < VERSIONS.length - 1 && (
            <span className="rail__arrow" aria-hidden="true">
              <Icon name="chevronRight" size={16} color="#C4B5FD" opacity={0.9} strokeWidth={1.8} />
            </span>
          )}
        </div>
      ))}
    </Reveal>
  );
}

export default function Versions() {
  return (
    <section className="section versions" id="versions" aria-labelledby="versions-title">
      <Lighting design={[1920, 1080]} glows={GLOWS} seam />

      <div className="container">
        <header className="section-head">
          <Reveal className="chip">
            <span className="edition-dots" aria-hidden="true">
              {VERSIONS.map((v) => (
                <span key={v.id} style={{ background: gradient(v.colors, '135deg') }} />
              ))}
            </span>
            FLARE EDIT VERSIONS
          </Reveal>
          <Reveal as="h2" id="versions-title" className="display section-title" delay={80}>
            Choose Your <em>Creative Power.</em>
          </Reveal>
          <Reveal as="p" className="lede versions__lede" delay={160}>
            Four editions. One creative universe. <strong>Start free · upgrades from $1.49 a month.</strong>
          </Reveal>
        </header>

        <ProgressionRail />

        <div className="versions__grid">
          {VERSIONS.map((v, i) => (
            <Reveal key={v.id} delay={120 + i * 110} className="versions__cell">
              <VersionCard version={v} />
            </Reveal>
          ))}
        </div>

        <Reveal as="p" className="versions__footnote" delay={200}>
          FLARE EDIT is free forever. PLUS, PRO and ULTRA run for 1, 10, 20 or 48 months, paid once — from $1.49, $2.99 and $6.99 a month on 48 months. Each edition includes everything before it.
        </Reveal>
      </div>
    </section>
  );
}
