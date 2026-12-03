import Reveal from '../Reveal.jsx';
import Icon from '../Icon.jsx';
import { useToast } from '../Toast.jsx';
import { scrollToId } from '../../lib/scroll.js';
import { EditorMock, AdjustPanel, TimelineMock } from './Mock.jsx';
import './landing.css';

function useEnterEditor() {
  const toast = useToast();
  return () => {
    toast('Opening FLARE EDIT…', 'Start free — PLUS, PRO and ULTRA are ₹3 each.');
    window.location.href = '/editor.html';
  };
}

/** Silky dark backdrop (pure CSS/SVG, no image). */
function Silk() {
  return (
    <div className="lp-silk" aria-hidden="true">
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="lpSilkA" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.09" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lpSilkB" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff6a4d" stopOpacity="0" />
            <stop offset="0.55" stopColor="#ff6a4d" stopOpacity="0.1" />
            <stop offset="1" stopColor="#ff6a4d" stopOpacity="0" />
          </linearGradient>
          <filter id="lpSilkBlur">
            <feGaussianBlur stdDeviation="18" />
          </filter>
        </defs>
        <g filter="url(#lpSilkBlur)">
          <path d="M-100 520 C 200 300, 520 760, 860 470 S 1400 260, 1700 420 L 1700 560 C 1400 420, 1120 720, 840 600 S 240 480, -100 700 Z" fill="url(#lpSilkA)" />
          <path d="M-100 300 C 300 120, 640 420, 980 260 S 1500 120, 1700 200 L 1700 280 C 1440 220, 1180 400, 960 360 S 320 230, -100 420 Z" fill="url(#lpSilkB)" />
          <path d="M-100 760 C 260 640, 600 900, 1000 760 S 1500 640, 1700 700 L 1700 820 C 1480 760, 1220 920, 980 880 S 300 780, -100 900 Z" fill="url(#lpSilkA)" />
        </g>
      </svg>
    </div>
  );
}

export function LandingHero() {
  const enter = useEnterEditor();
  return (
    <section className="lp-hero" id="top" aria-labelledby="lp-hero-title">
      <Silk />
      <div className="lp-hero__copy">
        <span className="lp-eyebrow lp-in" style={{ '--i': 0 }}>
          <span className="lp-dot" /> FLARE EDIT by FLAMESONE
        </span>
        <h1 id="lp-hero-title" className="lp-hero__title lp-in" style={{ '--i': 1 }}>
          The video editor built
          <br />
          for modern creators
        </h1>
        <p className="lp-hero__lede lp-in" style={{ '--i': 2 }}>
          Cut, colour-grade and export cinematic videos right in your browser. FLARE EDIT brings a professional timeline, filters and pro adjustments together in one fast studio.
        </p>
        <div className="lp-hero__ctas lp-in" style={{ '--i': 3 }}>
          <button className="lp-btn lp-btn--coral" onClick={enter}>
            Start Editing <Icon name="arrowRight" size={17} strokeWidth={1.9} className="arrow" />
          </button>
          <button className="lp-btn lp-btn--dark" onClick={() => scrollToId('overview')}>
            Learn More
          </button>
        </div>
      </div>

      <div className="lp-hero__stage lp-in" style={{ '--i': 4 }}>
        <div className="lp-hero__tilt">
          <EditorMock />
        </div>
      </div>
    </section>
  );
}

export function Purpose() {
  const enter = useEnterEditor();
  return (
    <section className="lp-sec lp-purpose" id="overview" aria-labelledby="lp-purpose-title">
      <div className="lp-wrap">
        <Reveal as="header" className="lp-head">
          <span className="lp-eyebrow">
            <span className="lp-dot" /> Why FLARE EDIT
          </span>
          <h2 id="lp-purpose-title" className="lp-h2">
            Purpose-built for creators
            <br />
            who want results
          </h2>
          <p className="lp-sub">Everything you need to go from raw footage to a finished story — without the learning curve or the heavy install.</p>
        </Reveal>

        <div className="lp-bento">
          <Reveal className="lp-card lp-card--adjust" delay={60}>
            <div className="lp-card__media lp-card__media--panel">
              <AdjustPanel compact tabs={['Basic', 'HSL', 'Curves', 'Color Wheel']} />
            </div>
            <div className="lp-card__text">
              <h3>Pro colour, made simple</h3>
              <p>Live histogram, LUTs and precise adjustments that keep skin tones natural.</p>
            </div>
          </Reveal>

          <Reveal className="lp-card lp-card--intro" delay={120}>
            <span className="lp-badge">
              <Icon name="sparkle" size={13} /> FLARE 1.0
            </span>
            <h3 className="lp-card__big">Edit your videos with ease</h3>
            <p>
              Drag clips onto the timeline, trim with frame accuracy, add music, titles and transitions, then export in high quality. FLARE EDIT runs in the browser on any modern computer — your projects stay with you.
            </p>
            <ul className="lp-ticks">
              {['Multi-track timeline', 'Filters, LUTs & adjustments', 'Titles, music & transitions', 'Fast export in HD and 4K'].map((t) => (
                <li key={t}>
                  <Icon name="check" size={14} strokeWidth={2.2} /> {t}
                </li>
              ))}
            </ul>
            <button className="lp-btn lp-btn--coral lp-btn--sm" onClick={enter}>
              Try it free <Icon name="arrowRight" size={15} strokeWidth={1.9} className="arrow" />
            </button>
          </Reveal>

          <Reveal className="lp-card lp-card--timeline" delay={180}>
            <div className="lp-card__media">
              <TimelineMock rows="short" />
            </div>
            <div className="lp-card__text">
              <h3>A timeline that keeps up</h3>
              <p>Video, audio and overlays on separate tracks with snapping, splitting and smooth scrubbing.</p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

export function Showcase() {
  return (
    <section className="lp-sec lp-showcase" aria-labelledby="lp-showcase-title">
      <div className="lp-wrap">
        <Reveal className="lp-quote">
          <figure className="lp-quote__photo">
            <img src="/landing/creator-portrait.jpg" alt="Portrait of a creator in sunglasses against a red background" loading="lazy" width="900" height="1350" />
          </figure>
          <div className="lp-quote__body">
            <span className="lp-eyebrow">
              <span className="lp-dot" /> Our promise
            </span>
            <blockquote id="lp-showcase-title" className="lp-quote__text">
              “We built FLARE EDIT so every creator can make videos that look and feel professional — without expensive software, powerful hardware or years of practice.”
            </blockquote>
            <div className="lp-quote__by">
              <span className="lp-quote__mark">F</span>
              <span>
                <b>The FLAMESONE team</b>
                <small>Makers of FLARE EDIT</small>
              </span>
            </div>
            <dl className="lp-stats">
              <div>
                <dt>₹0</dt>
                <dd>to start with the Free plan</dd>
              </div>
              <div>
                <dt>₹3</dt>
                <dd>for PLUS, PRO or ULTRA</dd>
              </div>
              <div>
                <dt>30 days</dt>
                <dd>of access per paid plan</dd>
              </div>
            </dl>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function EditSmarter() {
  const enter = useEnterEditor();
  return (
    <section className="lp-sec lp-smarter" aria-labelledby="lp-smarter-title">
      <div className="lp-wrap">
        <Reveal className="lp-smarter__card">
          <Silk />
          <div className="lp-smarter__copy">
            <h2 id="lp-smarter-title" className="lp-h2">
              Edit smarter, not harder.
            </h2>
            <p className="lp-sub">Open FLARE EDIT, drop in your footage and start creating in seconds. Upgrade only when you need more.</p>
            <div className="lp-hero__ctas">
              <button className="lp-btn lp-btn--coral" onClick={enter}>
                Start Editing <Icon name="arrowRight" size={17} strokeWidth={1.9} className="arrow" />
              </button>
              <button className="lp-btn lp-btn--dark" onClick={() => scrollToId('versions')}>
                View Plans
              </button>
            </div>
          </div>
          <div className="lp-smarter__stage" aria-hidden="true">
            <div className="lp-smarter__tilt">
              <TimelineMock rows="full" />
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

const FOOT = [
  {
    title: 'Product',
    links: [
      ['FLARE EDIT', () => scrollToId('top')],
      ['Features', () => scrollToId('features')],
      ['Plans & Pricing', () => scrollToId('versions')],
      ['Open Editor', () => (window.location.href = '/editor.html')],
    ],
  },
  {
    title: 'Company',
    links: [
      ['About FLAMESONE', () => scrollToId('overview')],
      ['Our promise', () => document.querySelector('.lp-showcase')?.scrollIntoView({ behavior: 'smooth' })],
      ['Contact', 'mailto:flamesoneofficial@gmail.com'],
    ],
  },
  {
    title: 'Resources',
    links: [
      ['Creative Tools', () => scrollToId('tools')],
      ['Account & Billing', '/account.html?view=dashboard'],
      ['Reset password', '/account.html?view=forgot'],
    ],
  },
  {
    title: 'Developers',
    links: [
      ['Concept editor', '/concept.html'],
      ["Editor app", "/editor.html"],
    ],
  },
];

export function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer__grid">
        <div className="lp-footer__brand">
          <span className="lp-footer__logo">FLAMESONE</span>
          <p>FLARE EDIT is a browser-based video editor by FLAMESONE — made for creators who want professional results without the complexity.</p>
          <div className="lp-footer__pay">Secure payments by Razorpay</div>
        </div>
        {FOOT.map((col) => (
          <nav key={col.title} className="lp-footer__col" aria-label={col.title}>
            <h4>{col.title}</h4>
            <ul>
              {col.links.map(([label, act]) => (
                <li key={label}>
                  {typeof act === 'string' ? <a href={act}>{label}</a> : <button onClick={act}>{label}</button>}
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="lp-wrap lp-footer__base">
        <span>© {new Date().getFullYear()} FLAMESONE. All rights reserved.</span>
        <span>FLARE EDIT · Made for creators</span>
      </div>
    </footer>
  );
}
