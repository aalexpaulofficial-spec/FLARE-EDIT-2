import { useEffect, useRef } from 'react';
import Reveal from '../Reveal.jsx';
import Icon from '../Icon.jsx';
import { useToast } from '../Toast.jsx';
import { scrollToId } from '../../lib/scroll.js';
import { EditorMock, AdjustPanel, TimelineMock } from './Mock.jsx';
import { WINDOWS_DOWNLOAD } from '../../data/desktop.js';
import { isDesktop } from '../../lib/platform.js';
import { usePromotion, promoDate } from '../../lib/promo.js';
import { DOCS, legalHref } from '../../legal/docs.js';
import './landing.css';
import './sections.css';

function useEnterEditor() {
  const toast = useToast();
  return () => {
    toast('Opening FLARE EDIT…', 'Start free — PLUS from $1.49, PRO from $2.99 and ULTRA from $6.99 a month (48-month plans), with 1 extra year free on PLUS and PRO.');
    window.location.href = '/account.html?view=dashboard'; // sign in if needed, then ENTER STUDIO
  };
}

/**
 * Scroll-linked progress: writes --p (0 → 1) on the element as it travels from the
 * bottom of the viewport to its top. Used to flatten the tilted mock-ups while scrolling.
 */
function useScrollProgress() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height * 0.5)));
      el.style.setProperty('--p', p.toFixed(3));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);
  return ref;
}

/** Glossy dark silk streaks behind the hero (pure SVG, no image). */
function Silk() {
  return (
    <div className="lp-silk" aria-hidden="true">
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="lpSilkA" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.45" stopColor="#fff" stopOpacity="0.13" />
            <stop offset="0.6" stopColor="#fff" stopOpacity="0.05" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lpSilkB" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#000" stopOpacity="0.55" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </linearGradient>
          <filter id="lpBlur" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="22" />
          </filter>
        </defs>
        <g filter="url(#lpBlur)">
          <path d="M-120 640 C 220 560, 420 520, 700 420 S 1180 160, 1560 120 L 1560 230 C 1220 260, 960 420, 700 520 S 200 700, -120 760 Z" fill="url(#lpSilkA)" />
          <path d="M-120 520 C 260 470, 520 380, 780 280 S 1220 60, 1560 30 L 1560 90 C 1240 120, 980 300, 760 360 S 240 560, -120 600 Z" fill="url(#lpSilkA)" opacity="0.6" />
          <path d="M-120 760 C 300 700, 640 640, 980 520 S 1400 360, 1560 330 L 1560 420 C 1380 460, 1100 600, 900 660 S 300 820, -120 880 Z" fill="url(#lpSilkB)" />
        </g>
      </svg>
    </div>
  );
}

/** "Download for Windows" — only once a tested installer is published (src/data/desktop.js), never inside the app. */
function WindowsDownload() {
  if (!WINDOWS_DOWNLOAD.url || isDesktop()) return null;
  return (
    <a className="lp-btn lp-btn--win" href={WINDOWS_DOWNLOAD.url} download aria-label={`Download FLARE EDIT for Windows${WINDOWS_DOWNLOAD.version ? ` ${WINDOWS_DOWNLOAD.version}` : ''} — Windows only`}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M3 5.1 10.4 4v7.1H3V5.1Zm8.4-1.2L21 2.5v8.6h-9.6V3.9ZM3 12.9h7.4V20L3 18.9v-6Zm8.4 0H21v8.6l-9.6-1.4v-7.2Z" />
      </svg>
      Download for Windows
      <small>
        {WINDOWS_DOWNLOAD.version ? `v${WINDOWS_DOWNLOAD.version}` : 'Windows 10/11'}
        {WINDOWS_DOWNLOAD.size ? ` · ${WINDOWS_DOWNLOAD.size}` : ''}
      </small>
    </a>
  );
}

export function LandingHero() {
  const enter = useEnterEditor();
  const stage = useScrollProgress();
  const promo = usePromotion();
  return (
    <section className="lp-hero" id="top" aria-labelledby="lp-hero-title">
      <Silk />
      <div className="lp-wrap lp-hero__copy">
        {promo && (
          <button type="button" className="lp-promo-pill lp-in" style={{ '--i': 0 }} onClick={() => scrollToId('versions')}>
            <b>V2 – Free for 1 Year</b>
            <span>FLARE EDIT PLUS is free for everyone until {promoDate(promo.ends_at)}</span>
            <Icon name="arrowRight" size={13} strokeWidth={2} />
          </button>
        )}
        <h1 id="lp-hero-title" className="lp-h1 lp-in" style={{ '--i': 0 }}>
          Turn every idea into
          <br />
          <span className="lp-mute">a cinematic story</span>
        </h1>
        <p className="lp-lede lp-in" style={{ '--i': 1 }}>
          FLARE EDIT by FLAMESONE — a pro timeline, colour grading and AI tools, in your browser or on Windows. Start free.
        </p>
        <div className="lp-ctas lp-in" style={{ '--i': 2 }}>
          <button className="lp-btn lp-btn--accent" onClick={enter}>
            Start Editing <Icon name="arrowRight" size={15} strokeWidth={1.9} className="arrow" />
          </button>
          <WindowsDownload />
          <button className="lp-btn lp-btn--dark" onClick={() => scrollToId('overview')}>
            Learn More
          </button>
        </div>
      </div>

      <div className="lp-hero__stage lp-in" style={{ '--i': 3 }} ref={stage}>
        <div className="lp-hero__tilt">
          <EditorMock />
        </div>
      </div>
    </section>
  );
}

export function Purpose() {
  return (
    <section className="lp-sec lp-purpose" id="overview" aria-labelledby="lp-purpose-title">
      <div className="lp-wrap">
        <Reveal as="header" className="lp-head">
          <h2 id="lp-purpose-title" className="lp-h2">
            A creator-first <span className="lp-mute">studio for cutting</span>
            <br />
            and colouring videos
          </h2>
          <p className="lp-p">
            FLARE EDIT is designed for modern video creators. Trim with frame accuracy, perfect every colour and bring your story to life — without heavy installs.
          </p>
        </Reveal>
      </div>

      <div className="lp-rail">
        <Reveal className="lp-tile lp-tile--panel" delay={60}>
          <AdjustPanel compact />
        </Reveal>
        <Reveal className="lp-rail__text" delay={140}>
          <h3 className="lp-h3">
            Colour, cut and
            <br />
            <span className="lp-mute">export</span> with ease
          </h3>
          <p className="lp-p">From LUTs and histograms to a multi-track timeline, FLARE EDIT gives you the tools to make editing fast and enjoyable.</p>
        </Reveal>
        <Reveal className="lp-tile lp-tile--timeline" delay={220}>
          <TimelineMock rows="short" />
        </Reveal>
      </div>

      <Reveal className="lp-wrap lp-purpose__shot" delay={100}>
        <EditorMock />
      </Reveal>
    </section>
  );
}

const PROMISES = [
  ['<path d="M12 3.5 14.4 9l5.6.5-4.3 3.7 1.3 5.5L12 15.8l-5 2.9 1.3-5.5L4 9.5 9.6 9z"/>', 'Free to start, forever', 'FLARE EDIT is free with no time limit — and FLARE EDIT PLUS is free for everyone for a whole year.'],
  ['<rect x="4" y="5" width="16" height="12" rx="2.5"/><path d="M8.5 20h7M12 17v3"/>', 'Your footage stays yours', 'Videos, photos and audio are edited on your own device. We never upload them.'],
  ['<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.5V9h4.5"/>', 'No surprise charges', 'Pay once for 1, 10, 20 or 48 months. Nothing renews automatically — you decide.'],
  ['<path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>', 'No ads, no tracking', 'No analytics, no advertising, no selling your data. Just you and your story.'],
];

export function Showcase() {
  return (
    <section className="lp-sec lp-showcase" aria-labelledby="lp-showcase-title">
      <div className="lp-wrap">
        <Reveal as="header" className="lp-head">
          <h2 id="lp-showcase-title" className="lp-h2">
            Made by creators,
            <br />
            <span className="lp-mute">for</span> creators
          </h2>
          <p className="lp-p">Why FLAMESONE built FLARE EDIT — and what you can count on.</p>
        </Reveal>

        <Reveal className="lp-promise" delay={100}>
          <div className="lp-promise__lead">
            <span className="lp-promise__kicker">Our promise</span>
            <h3>
              Every creator deserves to make something <em>unforgettable.</em>
            </h3>
            <p>
              Great stories shouldn’t wait for expensive software, a powerful computer or years of practice. FLARE EDIT puts cinematic transitions, premium titles, colour and AI tools in your hands — so the only limit is your imagination.
            </p>
            <span className="lp-promise__by">The FLAMESONE team · Makers of FLARE EDIT</span>
          </div>
          <ul className="lp-promise__grid">
            {PROMISES.map(([icon, title, text]) => (
              <li key={title}>
                <span className="lp-promise__ico" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: icon }} />
                </span>
                <b>{title}</b>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}

export function EditSmarter() {
  const enter = useEnterEditor();
  const stage = useScrollProgress();
  return (
    <section className="lp-sec lp-smarter" aria-labelledby="lp-smarter-title">
      <div className="lp-wrap">
        <Reveal as="header" className="lp-head">
          <h2 id="lp-smarter-title" className="lp-h2">
            Create more, <span className="lp-mute">stress less.</span>
          </h2>
          <p className="lp-p">Begin your next project with FLARE EDIT today.</p>
          <button className="lp-btn lp-btn--accent lp-btn--sm" onClick={enter}>
            Start Editing <Icon name="arrowRight" size={14} strokeWidth={1.9} className="arrow" />
          </button>
        </Reveal>
      </div>
      <div className="lp-smarter__stage" ref={stage} aria-hidden="true">
        <div className="lp-smarter__tilt">
          <TimelineMock rows="full" />
        </div>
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
      ['Plans', () => scrollToId('versions')],
      ['Open Editor', '/editor.html'],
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
    title: 'Legal',
    links: DOCS.map((d) => [d.title, legalHref(d.slug)]),
  },
  {
    title: 'Developers',
    links: [
      ['Concept editor', '/concept.html'],
      ['Editor app', '/editor.html'],
    ],
  },
];

export function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer__grid">
        <div className="lp-footer__brand">
          <span className="lp-footer__logo">
            <img src="/brand/flare-edit-icon-64.png" alt="" width="34" height="34" />
            FLAMESONE
          </span>
          <p>
            Edit your videos with FLARE EDIT.
            <br />
            Cut, grade and export in your browser.
            <br />
            All in one studio.
          </p>
        </div>
        {FOOT.map((col) => (
          <nav key={col.title} className="lp-footer__col" aria-label={col.title}>
            <h4>{col.title}</h4>
            <ul>
              {col.links.map(([label, act]) => (
                <li key={label}>{typeof act === 'string' ? <a href={act}>{label}</a> : <button onClick={act}>{label}</button>}</li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="lp-wrap lp-footer__base">
        <span>© {new Date().getFullYear()} FLAMESONE. All rights reserved.</span>
        <span>Secure payments by Razorpay</span>
      </div>
    </footer>
  );
}
