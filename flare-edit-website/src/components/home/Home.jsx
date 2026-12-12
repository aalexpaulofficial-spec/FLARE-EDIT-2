import { useEffect, useRef, useState } from 'react';
import Icon from '../Icon.jsx';
import { useToast } from '../Toast.jsx';
import { LegalLink } from '../../legal/LegalLink.jsx';
import { DOCS, legalHref } from '../../legal/docs.js';
import { VERSIONS, priceLabel, versionName } from '../../data/versions.js';
import { priceIn, fmtIn, dealIn, perMonthIn, payCurrency, setPayCurrency, PAY_METHODS, BEST_PERIOD, MONTHS, BONUS_DAYS, checkoutUrl, FREE_YEAR_OFFER_ENDS } from '../../data/pricing.js';
import { usePromotion, promoDate } from '../../lib/promo.js';
import { WINDOWS_DOWNLOAD } from '../../data/desktop.js';
import { isDesktop } from '../../lib/platform.js';
import './home.css';

/**
 * FLARE EDIT landing page — light "sky" design (structure and styling after the Moviq Framer template,
 * free on the Framer Marketplace), with FLARE EDIT branding, real features, plans and prices.
 * Behaviour kept from the previous landing page: sign-in state, editor / dashboard links,
 * Windows download (src/data/desktop.js), the running promotion (Supabase › promotions) and
 * checkout routing (/account.html?view=checkout&plan=<plan>&period=<m1|m10|m20|m48>&cur=<c>).
 */

/* Photos: Unsplash License (free for commercial use). Hotlinked for the localhost preview. */
// Free-licence Unsplash photos (unsplash.com/license), hotlinked for the localhost preview.
const UNS = (id, w = 2400) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;
const IMG = {
  look: UNS('1695808403939-39e7f6dd3e00', 1400), // cyclist at golden hour (panning shot)
  ctaOne: UNS('1522778119026-d647f0596c20', 2000), // football stadium and pitch
  ctaTwo: UNS('1521737604893-d14cc237f11d', 2000), // creative team at work
  tabColour: UNS('1611002651516-019ca76848fa', 1200), // photographer shooting in warm light
  tabAudio: UNS('1525201548942-d8732f6617a0', 1200), // acoustic guitarist
  tabAi: UNS('1779896412277-c4fd15c7a89c', 1200), // creator editing video at his monitors
  cutout: UNS('1785807047387-423f3e00a030', 900), // speaker with a microphone
  captions: UNS('1758273706019-159653a8f684', 900), // creator filming herself
  reframe: UNS('1714840961998-8d6c02ace00b', 1200), // tennis serve
  looks: UNS('1774289788730-dbfdc057b813', 800), // basketball players going up for a shot
  lowerThird: UNS('1517466787929-bc90951d0974', 1200), // footballer mid-kick
  sky: UNS('1601345459799-245d61f56121', 3000), // blue sky with thin wispy cirrus clouds
  editor: '/hero/flare-edit-editor-v5.webp', // the current editor with its sample project
};

/* ------------------------------------------------------------------ helpers */

function useSignedIn() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let unsub = () => {};
    let dead = false;
    import('../../lib/supabase.js').then(({ watchAuth }) => {
      if (!dead) unsub = watchAuth((s) => setSignedIn(!!s));
    });
    return () => {
      dead = true;
      unsub();
    };
  }, []);
  return signedIn;
}

/** Framer-style "appear": fades and lifts children with [data-in] once they scroll into view. */
function useAppear(root) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    // Anything whose top has reached 92% of the viewport (or that we've scrolled past) appears —
    // also elements mounted later (tab panels, FAQ answers).
    const check = () => {
      raf = 0;
      const line = window.innerHeight * 0.92;
      el.querySelectorAll('[data-in]:not([data-shown])').forEach((n) => {
        if (reduced || n.getBoundingClientRect().top < line) n.setAttribute('data-shown', '');
      });
    };
    let last = 0;
    const queue = () => {
      const now = performance.now();
      if (now - last > 60) { last = now; check(); } // run straight away (timers are throttled in background tabs)
      else if (!raf) raf = setTimeout(check, 60);
    };
    check();
    const mo = new MutationObserver(queue);
    mo.observe(el, { childList: true, subtree: true });
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    const t = setTimeout(check, 400);
    return () => {
      mo.disconnect();
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      clearTimeout(raf);
      clearTimeout(t);
    };
  }, [root]);
}

const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

function useEnter() {
  const toast = useToast();
  return () => {
    toast('Opening FLARE EDIT…', 'Sign in, then ENTER STUDIO from your dashboard.');
    window.location.href = '/account.html?view=dashboard';
  };
}

/** Button whose label rolls up on hover (two stacked copies), like the reference. */
function Roll({ children }) {
  return (
    <span className="fh-roll">
      <span>{children}</span>
      <span aria-hidden="true">{children}</span>
    </span>
  );
}

const ArrowDot = ({ light }) => (
  <span className={`fh-dot ${light ? 'fh-dot--light' : ''}`} aria-hidden="true">
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 11 11 5M6 5h5v5" />
    </svg>
  </span>
);

const WinGlyph = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M3 5.1 10.4 4v7.1H3V5.1Zm8.4-1.2L21 2.5v8.6h-9.6V3.9ZM3 12.9h7.4V20L3 18.9v-6Zm8.4 0H21v8.6l-9.6-1.4v-7.2Z" />
  </svg>
);

/** Second hero / CTA action: the Windows installer when published (not inside the app), else the plans. */
function SecondAction({ className = 'fh-btn fh-btn--white' }) {
  if (WINDOWS_DOWNLOAD.url && !isDesktop())
    return (
      <a className={className} href={WINDOWS_DOWNLOAD.url} download aria-label={`Download FLARE EDIT for Windows ${WINDOWS_DOWNLOAD.version || ''} — Windows only`}>
        <WinGlyph />
        <Roll>Download for Windows</Roll>
      </a>
    );
  return (
    <button type="button" className={className} onClick={() => go('pricing')}>
      <Roll>See Plans</Roll>
    </button>
  );
}

const GradIcon = ({ name, on }) => (
  <span className={`fh-gicon ${on ? 'is-on' : ''}`} aria-hidden="true">
    <Icon name={name} size={20} strokeWidth={1.6} />
  </span>
);

const Check = ({ muted }) => (
  <span className={`fh-check ${muted ? 'fh-check--muted' : ''}`} aria-hidden="true">
    <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.6 8.3 6.6 11.2 12.4 5" />
    </svg>
  </span>
);

const Cross = () => (
  <span className="fh-check fh-check--x" aria-hidden="true">
    <svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
    </svg>
  </span>
);

/* --------------------------------------------------------------------- nav */

const LINKS = [
  ['Home', 'top'],
  ['Features', 'features'],
  ['Tools', 'tools'],
  ['Pricing', 'pricing'],
  ['FAQ', 'faq'],
];

function Nav() {
  const signedIn = useSignedIn();
  const enter = useEnter();
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const nav = (id) => (setOpen(false), go(id));
  const to = (u) => (window.location.href = u);
  return (
    <header className={`fh-nav ${solid ? 'is-solid' : ''} ${open ? 'is-open' : ''}`}>
      <nav className="fh-nav__bar" aria-label="Primary">
        <button className="fh-nav__brand" onClick={() => nav('top')} aria-label="FLARE EDIT — back to top">
          <img src="/brand/flare-edit-icon-64.png" alt="" width="34" height="34" />
          <span>
            FLARE EDIT<small>by FLAMESONE</small>
          </span>
        </button>
        <ul className="fh-nav__links">
          {LINKS.map(([l, id]) => (
            <li key={id}>
              <button onClick={() => nav(id)}>{l}</button>
            </li>
          ))}
        </ul>
        <div className="fh-nav__end">
          {signedIn ? (
            <>
              <button className="fh-nav__text" onClick={() => to('/account.html?view=dashboard')}>
                Dashboard
              </button>
              <button className="fh-btn fh-btn--grad fh-btn--nav" onClick={enter}>
                <Roll>Enter Editor</Roll>
                <ArrowDot light />
              </button>
            </>
          ) : (
            <>
              <button className="fh-nav__text" onClick={() => to('/account.html?view=signin')}>
                Sign In
              </button>
              <button className="fh-btn fh-btn--grad fh-btn--nav" onClick={() => to('/account.html?view=signup')}>
                <Roll>Get Started</Roll>
                <ArrowDot light />
              </button>
            </>
          )}
        </div>
        <button className="fh-nav__burger" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Toggle menu">
          <Icon name={open ? 'close' : 'menu'} size={20} />
        </button>
      </nav>
      <div className="fh-nav__sheet" hidden={!open}>
        {LINKS.map(([l, id]) => (
          <button key={id} onClick={() => nav(id)}>
            {l}
          </button>
        ))}
        <div className="fh-nav__sheet-end">
          {signedIn ? (
            <>
              <button className="fh-btn fh-btn--white" onClick={() => to('/account.html?view=dashboard')}>
                Dashboard
              </button>
              <button className="fh-btn fh-btn--dark" onClick={enter}>
                Enter Editor
              </button>
            </>
          ) : (
            <>
              <button className="fh-btn fh-btn--white" onClick={() => to('/account.html?view=signin')}>
                Sign In
              </button>
              <button className="fh-btn fh-btn--dark" onClick={() => to('/account.html?view=signup')}>
                Get Started
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

/* -------------------------------------------------------------------- hero */

/* The curved, endlessly looping row of cards under the hero headline. */
const ARCI = (id, crop = 'faces,center') => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&crop=${crop}&w=640&h=720&q=80`;
const ARC = [
  [ARCI('1787186588733-26bdc466b4bb', 'faces'), 'Music videos'], // man with headphones under a blue sky
  [ARCI('1588590560438-5e27fe3f6b71'), 'Colour grading'], // portrait in blue light with a VR headset
  [ARCI('1513569143478-b38b2c0ef97f'), 'Slow motion'], // surfer on a wave at an orange sunset
  [ARCI('1599501887769-a945a7e4fece'), 'Action shots'], // skateboarder mid-jump under a blue sky
  [ARCI('1587050265310-1a2d98ccce5f'), 'Cinema cameras'], // videographer with a cinema camera
  [ARCI('1724157578095-7753db2752cf'), 'Tech reviews'], // man in a VR headset against a blue sky
  [ARCI('1464375117522-1311d6a5b81f'), 'Live concerts'], // guitarist on stage
  [ARCI('1586300984661-2b9da5de557d'), 'Skate edits'], // skater holding his board under a cloudy sky
  [ARCI('1689082511794-8145fb959503'), 'Portraits'], // young man under a blue sky
  [ARCI('1614660762109-bb0157fcbd7d'), 'Sports'], // runner among orange autumn trees
];

/**
 * Concave carousel: the cards glide right-to-left forever. Each card's size and angle come from
 * where it is: smallest and flat in the middle, larger and turned towards the centre at the edges,
 * so the row always looks like the inside of a curved wall. Pauses on hover; still for reduced motion.
 */
function Arc() {
  const ref = useRef(null);
  useEffect(() => {
    const ul = ref.current;
    if (!ul) return undefined;
    const cards = [...ul.children];
    const n = cards.length;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let off = 0;
    let last = performance.now();
    let raf = 0;
    let paused = false;
    const frame = (now) => {
      const dt = Math.min(64, now - last);
      last = now;
      const W = ul.clientWidth;
      const step = cards[0].offsetWidth * 1.29; // distance between card centres, in "loop" space
      const total = step * n;
      if (!paused && !still) off = (off + dt * W * 0.000045) % total;
      for (let i = 0; i < n; i++) {
        let x = (((i * step - off) % total) + total) % total; // 0 … total
        x -= total / 2; // centred
        const u = x / (W / 2); // −1 … 1 across the frame
        const t = Math.min(Math.abs(u), 1.4);
        const X = Math.sign(u) * (W / 2) * t * (0.92 + 0.1 * t); // spread a little towards the edges
        const sx = 1 + 0.32 * t * t;
        const sy = 1 + 0.66 * t * t;
        const a = -Math.sign(u) * Math.min(t, 1.2) * 22;
        const c = cards[i];
        c.style.transform = `translate(-50%, -50%) translateX(${X.toFixed(1)}px) perspective(900px) rotateY(${a.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
        c.style.zIndex = String(Math.round(t * 10));
        c.style.visibility = t > 1.35 ? 'hidden' : 'visible';
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const stop = () => (paused = true);
    const go = () => (paused = false);
    ul.addEventListener('mouseenter', stop);
    ul.addEventListener('mouseleave', go);
    return () => {
      cancelAnimationFrame(raf);
      ul.removeEventListener('mouseenter', stop);
      ul.removeEventListener('mouseleave', go);
    };
  }, []);
  return (
    <ul className="fh-arc" ref={ref} aria-label="Made with FLARE EDIT" data-in style={{ '--d': '220ms' }}>
      {ARC.map(([src, label]) => (
        <li key={label} className="fh-arc__card">
          <img src={src} alt={label} decoding="async" />
        </li>
      ))}
    </ul>
  );
}

const OFFER_END = Date.parse(FREE_YEAR_OFFER_ENDS);
const offerOpen = () => Date.now() < OFFER_END;

/** Time left until the launch offer ends, ticking every second → { d, h, m, s } or null once it has ended. */
function useCountdown(end) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (Date.now() >= end) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [end]);
  const left = Math.max(0, end - now);
  if (!left) return null;
  const sec = Math.floor(left / 1000);
  return { d: Math.floor(sec / 86400), h: Math.floor(sec / 3600) % 24, m: Math.floor(sec / 60) % 60, s: sec % 60 };
}

/**
 * Hero launch offer: "Newly launched — FLARE EDIT PLUS free for 1 year", with a live countdown to
 * FREE_YEAR_OFFER_ENDS (the server stops the claim at the same moment). Hidden once it has ended.
 */
function LaunchOffer() {
  const t = useCountdown(OFFER_END);
  if (!t) return null;
  const pad = (n) => String(n).padStart(2, '0');
  const parts = [
    [t.d, t.d === 1 ? 'day' : 'days'],
    [pad(t.h), 'hrs'],
    [pad(t.m), 'min'],
    [pad(t.s), 'sec'],
  ];
  return (
    <a className="fh-launch" href="/account.html?view=signup" data-in aria-label={`Newly launched: FLARE EDIT PLUS free for 1 year. Offer ends 31 December — ${t.d} days ${t.h} hours ${t.m} minutes left. Create your free account.`}>
      <span className="fh-launch__tag">
        <i aria-hidden="true" />
        Newly launched
      </span>
      <span className="fh-launch__text">
        <b>PLUS free for 1 year</b>
        <small>Offer ends 31 Dec</small>
      </span>
      <span className="fh-launch__clock" aria-hidden="true">
        {parts.map(([v, l]) => (
          <span key={l} className="fh-launch__unit">
            <b>{v}</b>
            <small>{l}</small>
          </span>
        ))}
      </span>
      <span className="fh-launch__cta" aria-hidden="true">
        Claim free <Icon name="arrowRight" size={14} />
      </span>
    </a>
  );
}

function Hero() {
  const enter = useEnter();
  const promo = usePromotion();
  return (
    <section className="fh-hero" id="top" aria-labelledby="fh-hero-title">
      <div className="fh-hero__frame">
        <img className="fh-hero__sky" src={IMG.sky} alt="" aria-hidden="true" />
        <div className="fh-hero__copy">
          {!promo && offerOpen() ? (
            <LaunchOffer />
          ) : (
          <button type="button" className="fh-badge" data-in onClick={() => go('pricing')}>
            {promo ? (
              <>
                V2 – Free for 1 Year <b>PLUS free until {promoDate(promo.ends_at)}</b>
              </>
            ) : (
              <>
                Free forever <b>no card · no watermark</b>
              </>
            )}
          </button>
          )}
          <WhatsAppStrip />
          <h1 id="fh-hero-title" data-in style={{ '--d': '60ms' }}>
            Turn Raw Clips Into
            <br />
            Stunning Videos Instantly.
          </h1>
          <p className="fh-hero__sub" data-in style={{ '--d': '100ms' }}>
            Cut, colour-grade, caption and export studio-quality videos in your browser or on Windows. No installs to
            wait for, no learning curve — just drag in your clips and create.
          </p>
          <div className="fh-hero__ctas" data-in style={{ '--d': '160ms' }}>
            <button className="fh-btn fh-btn--dark" onClick={enter}>
              <Roll>Start Editing</Roll>
              <ArrowDot light />
            </button>
            <SecondAction />
          </div>
        </div>
        <Arc />
        <div className="fh-hero__mist" aria-hidden="true" />
      </div>
    </section>
  );
}

/* The editor window under the "built for creators" line (as in the reference layout). */
function EditorShot() {
  return (
    <div className="fh-hero__app" data-in>
      <div className="fh-window">
        <div className="fh-window__bar">
          <i />
          <i />
          <i />
          <span>flareedit.com/editor</span>
        </div>
        <img src={IMG.editor} alt="The FLARE EDIT editor: media library, preview, colour adjustments and a multi-track timeline" width="1440" height="1010" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ marquee band */

const BAND = [
  ['captions', 'Auto captions'],
  ['color', 'Colour grading'],
  ['reframe', 'Smart reframe'],
  ['keyframe', 'Keyframes'],
  ['mask', 'Masks'],
  ['transition', 'Transitions'],
  ['title', 'Titles & lower thirds'],
  ['eraser', 'Object remover'],
  ['split', 'Split-screen'],
  ['audio', 'Audio & music'],
  ['expand', '4K, 8K & 10K export'],
];

function Band() {
  return (
    <section className="fh-band" aria-labelledby="fh-band-title">
      <h2 id="fh-band-title" data-in>
        Built for creators, filmmakers
        <br />
        <span>and everyday storytellers</span>
      </h2>
      <div className="fh-marquee" data-in style={{ '--d': '100ms' }}>
        <div className="fh-marquee__track">
          {[...BAND, ...BAND].map(([icon, label], i) => (
            <span key={i} className="fh-marquee__item" aria-hidden={i >= BAND.length}>
              <Icon name={icon} size={26} strokeWidth={1.5} />
              {label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- steps */

const STEPS = [
  ['folder', 'Import Your Footage', 'Drop in clips, photos and music — they stay on your device, nothing is uploaded.'],
  ['wand', 'Edit, Grade & Caption', 'Cut on the timeline, add transitions, titles, colour and AI captions in minutes.'],
  ['share', 'Export & Share', 'Render in HD, 2K with PRO, or 4K, 8K and 10K with ULTRA, and publish anywhere — no watermark, no waiting.'],
];

function Steps() {
  const [on, setOn] = useState(1);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setOn((i) => (i + 1) % 3), 2600);
    return () => clearInterval(t);
  }, [paused]);
  return (
    <section className="fh-sec" id="how" aria-labelledby="fh-steps-title">
      <div className="fh-panel fh-panel--steps">
        <header className="fh-head" data-in>
          <h2 id="fh-steps-title">
            Make pro videos in
            <br />3 simple steps
          </h2>
          <p>Go from raw footage to a finished film in one browser tab.</p>
        </header>
        <div className="fh-steps" onMouseLeave={() => setPaused(false)}>
          {STEPS.map(([icon, t, d], i) => (
            <article
              key={t}
              className={`fh-step ${on === i ? 'is-on' : ''}`}
              data-in
              style={{ '--d': `${i * 90}ms` }}
              onMouseEnter={() => (setPaused(true), setOn(i))}
            >
              <GradIcon name={icon} on />
              <h3>{t}</h3>
              <p>{d}</p>
              <span className="fh-pill">Step {i + 1}</span>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------ live look preview */

const LOOKS = [
  ['Default', 'none'],
  ['Film', 'contrast(1.12) saturate(0.82) sepia(0.18) brightness(0.98)'],
  ['Vivid', 'saturate(1.55) contrast(1.08)'],
  ['Clear', 'brightness(1.08) contrast(1.05) saturate(1.1)'],
  ['Teal & Orange', 'saturate(1.25) hue-rotate(-12deg) contrast(1.1)'],
  ['Mono', 'grayscale(1) contrast(1.15)'],
];

function LookDemo() {
  const [look, setLook] = useState(1);
  const [amount, setAmount] = useState(100);
  const filter = LOOKS[look][1] === 'none' ? 'none' : LOOKS[look][1];
  return (
    <section className="fh-sec" aria-labelledby="fh-look-title">
      <header className="fh-head" data-in>
        <h2 id="fh-look-title" className="fh-grad">
          See your footage turn into a film
        </h2>
        <p>Pick a look and watch the frame change — the same one-click looks you get in the editor.</p>
      </header>
      <div className="fh-look" data-in style={{ '--d': '100ms' }}>
        <div className="fh-look__form">
          <h3>Choose a look</h3>
          <div className="fh-look__chips" role="radiogroup" aria-label="Look">
            {LOOKS.map(([name], i) => (
              <button key={name} role="radio" aria-checked={look === i} className={look === i ? 'is-on' : ''} onClick={() => setLook(i)}>
                {name}
              </button>
            ))}
          </div>
          <label className="fh-look__field">
            <span>Intensity</span>
            <input type="range" min="0" max="100" value={amount} onChange={(e) => setAmount(+e.target.value)} />
            <b>{amount}%</b>
          </label>
          <div className="fh-look__row">
            <span>Aspect ratio</span>
            <b>16:9 · Landscape</b>
          </div>
          <div className="fh-look__row">
            <span>Export</span>
            <b>1080p HD · MP4</b>
          </div>
          <button className="fh-btn fh-btn--grad fh-btn--block" onClick={() => (window.location.href = '/editor.html')}>
            <Roll>Open in the editor</Roll>
            <Icon name="sparkle" size={16} strokeWidth={1.7} />
          </button>
          <small>Preview only — the editor grades your own footage with full colour controls.</small>
        </div>
        <div className="fh-look__stage">
          <div className="fh-look__frame">
            <img src={IMG.look} alt="Sample frame with the selected look applied" style={{ filter, opacity: 1 }} />
            <img src={IMG.look} alt="" aria-hidden="true" className="fh-look__base" style={{ opacity: 1 - amount / 100 }} />
            <span className="fh-look__tag">{LOOKS[look][0]}</span>
          </div>
          {/* A miniature of the FLARE EDIT timeline — the clips take the selected look live. */}
          <div className="fh-tl" aria-hidden="true" style={{ '--look': filter }}>
            <div className="fh-tl__ruler">
              {['0s', '2s', '4s', '6s', '8s', '10s', '12s'].map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
            <div className="fh-tl__row">
              <b>Video</b>
              <div className="fh-tl__lane">
                {[
                  ['3%', '38%', '50% 30%'],
                  ['42%', '24%', '30% 50%'],
                  ['67%', '30%', '70% 40%'],
                ].map(([l, w, pos], i) => (
                  <i key={i} className="fh-tl__clip" style={{ left: l, width: w }}>
                    {Array.from({ length: 6 }, (_, k) => (
                      <img key={k} src={IMG.look} alt="" style={{ objectPosition: pos }} />
                    ))}
                  </i>
                ))}
              </div>
            </div>
            <div className="fh-tl__row">
              <b>Text</b>
              <div className="fh-tl__lane">
                <i className="fh-tl__text" style={{ left: '6%', width: '22%' }}>T&nbsp; Race day</i>
                <i className="fh-tl__text" style={{ left: '46%', width: '18%' }}>T&nbsp; Final lap</i>
              </div>
            </div>
            <div className="fh-tl__row">
              <b>Audio</b>
              <div className="fh-tl__lane">
                <i className="fh-tl__wave" style={{ left: '3%', width: '94%' }}>
                  {Array.from({ length: 64 }, (_, k) => (
                    <s key={k} style={{ height: `${22 + Math.round(Math.abs(Math.sin(k * 0.9) * Math.cos(k * 0.31)) * 70)}%` }} />
                  ))}
                </i>
              </div>
            </div>
            <em className="fh-tl__head" />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ tools */

const TOOLS = [
  ['captions', 'Auto Captions', 'Turn speech into timed, styled captions automatically — right on your device.'],
  ['image', 'Background Removal', 'Cut people out of any shot and place them on a new background in one click.'],
  ['reframe', 'Smart Reframe', 'Reformat landscape video for vertical and square screens, keeping the subject in frame.'],
  ['color', 'AI Colour Grade', 'Balance and grade every clip with one tap, then fine-tune with wheels, curves and LUTs.'],
  ['eraser', 'AI Object Remover', 'Erase unwanted objects and people from your shots (FLARE EDIT ULTRA).'],
  ['split', 'Scene Detection', 'Find every cut in long footage automatically and split it into clean clips.'],
];

function Tools() {
  const [on, setOn] = useState(1);
  return (
    <section className="fh-sec" id="tools" aria-labelledby="fh-tools-title">
      <header className="fh-head" data-in>
        <h2 id="fh-tools-title" className="fh-grad">
          Tools to bring your ideas to life
        </h2>
        <p>Create, customise and publish stunning videos with powerful AI tools.</p>
      </header>
      <div className="fh-tools">
        {TOOLS.map(([icon, t, d], i) => (
          <article key={t} className={`fh-tool ${on === i ? 'is-on' : ''}`} data-in style={{ '--d': `${(i % 3) * 80}ms` }} onMouseEnter={() => setOn(i)}>
            <GradIcon name={icon} on={on === i} />
            <h3>{t}</h3>
            <p>{d}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------- CTA */

function Cta({ title, img, sub = 'Build pro-quality videos easily with our drag-and-drop timeline editor.' }) {
  const enter = useEnter();
  return (
    <section className="fh-sec fh-sec--tight">
      <div className="fh-cta" data-in>
        <img src={img} alt="" />
        <div className="fh-cta__shade" />
        <div className="fh-cta__copy">
          <h2>{title}</h2>
          <p>{sub}</p>
          <div className="fh-hero__ctas">
            <button className="fh-btn fh-btn--grad" onClick={enter}>
              <Roll>Start Editing Free</Roll>
              <ArrowDot />
            </button>
            <SecondAction />
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- features */

const TABS = [
  {
    id: 'edit',
    tab: 'Timeline Editing',
    title: 'Timeline editing, made effortless.',
    text: 'Arrange clips, music and titles on a multi-track timeline. Trim, split and ripple-edit with precision, and watch every change play back instantly.',
    img: IMG.editor,
    items: ['Multi-track timeline', 'Trim, split & ripple edits', 'Transitions & effects', 'Titles & lower thirds', 'Split-screen templates', 'Speed controls', 'Keyframes & masks', 'Snapping & markers'],
  },
  {
    id: 'colour',
    tab: 'Colour',
    title: 'Cinematic colour, in a click.',
    text: 'Start from a one-click look, then shape it with exposure, temperature, HSL, curves, colour wheels and LUTs — with skin tones protected.',
    img: IMG.tabColour,
    items: ['One-click looks', 'Exposure & contrast', 'Temperature & tint', 'HSL & curves', 'Colour wheels', 'LUT support', 'Protect skin tones', 'AI colour grade'],
  },
  {
    id: 'audio',
    tab: 'Audio',
    title: 'Sound that feels finished.',
    text: 'Layer music, voice and effects. Balance levels, fade in and out, and shape the mix with professional audio tools.',
    img: IMG.tabAudio,
    items: ['Music & voice tracks', 'Volume & fades', 'Pitch & EQ', 'Audio from video', 'Beat-friendly markers', 'Auto captions from speech', 'Multiple audio layers', 'Export with audio'],
  },
  {
    id: 'ai',
    tab: 'AI Tools',
    title: 'AI that does the heavy lifting.',
    text: 'Captions, background removal, reframing, colour and object removal — FLARE EDIT’s AI runs on your device, so your footage never leaves it.',
    img: IMG.tabAi,
    items: ['Auto captions', 'Auto enhance', 'Scene detection', 'Smart reframe', 'Background removal', 'Face mosaic & relight', 'Portrait cutout', 'AI object remover'],
  },
];

function FeatureTabs() {
  const [tab, setTab] = useState(0);
  const t = TABS[tab];
  return (
    <section className="fh-sec" id="features" aria-labelledby="fh-feat-title">
      <header className="fh-head" data-in>
        <h2 id="fh-feat-title" className="fh-grad">
          Everything in one studio
        </h2>
        <p>From a quick cut to a polished film, edit faster with tools built for storytelling.</p>
      </header>
      <div className="fh-tabs" role="tablist" aria-label="Feature areas" data-in>
        {TABS.map((x, i) => (
          <button key={x.id} role="tab" aria-selected={tab === i} className={tab === i ? 'is-on' : ''} onClick={() => setTab(i)}>
            {x.tab}
          </button>
        ))}
        <span className="fh-tabs__bar" style={{ '--i': tab, '--n': TABS.length }} />
      </div>
      <div className="fh-feature" role="tabpanel" key={t.id} data-in>
        <div className="fh-feature__copy">
          <h3 className="fh-grad">{t.title}</h3>
          <p>{t.text}</p>
          <h4>What’s included:</h4>
          <ul>
            {t.items.map((x) => (
              <li key={x}>
                <Check />
                {x}
              </li>
            ))}
          </ul>
        </div>
        <div className="fh-feature__media">
          <img src={t.img} alt="" />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ bento */

function Bento() {
  const [lang, setLang] = useState(0);
  return (
    <section className="fh-sec" aria-labelledby="fh-bento-title">
      <header className="fh-head" data-in>
        <h2 id="fh-bento-title" className="fh-grad">
          Pro Tools. Cinematic Results.
          <br />
          Made Simple.
        </h2>
      </header>
      <div className="fh-bento">
        <article className="fh-card" data-in>
          <h3>Background Removal</h3>
          <p>Lift any subject off its background and drop it into a new scene.</p>
          <div className="fh-cutout">
            <img src={IMG.cutout} alt="" />
            <span className="fh-cutout__swap">
              <Icon name="compare" size={18} strokeWidth={1.7} />
            </span>
            <span className="fh-cutout__after">
              <img src={IMG.cutout} alt="" />
            </span>
          </div>
        </article>
        <article className="fh-card" data-in style={{ '--d': '80ms' }}>
          <h3>Auto Captions</h3>
          <p>Speech becomes timed, styled captions you can edit word by word.</p>
          <div className="fh-wave" aria-hidden="true">
            {Array.from({ length: 34 }, (_, i) => (
              <i key={i} style={{ '--h': `${18 + Math.round(Math.abs(Math.sin(i * 1.7)) * 70)}%` }} />
            ))}
          </div>
          <div className="fh-langs" role="radiogroup" aria-label="Caption style">
            {['Bold', 'Clean', 'Karaoke'].map((l, i) => (
              <button key={l} role="radio" aria-checked={lang === i} className={lang === i ? 'is-on' : ''} onClick={() => setLang(i)}>
                {l}
              </button>
            ))}
          </div>
          <div className={`fh-caption fh-caption--${lang}`}>
            <img src={IMG.captions} alt="" />
            <span>
              Every story <b>deserves</b> a great edit
            </span>
          </div>
        </article>
        <article className="fh-card" data-in style={{ '--d': '160ms' }}>
          <h3>Smart Reframe</h3>
          <p>One edit, every screen — landscape to vertical without losing the subject.</p>
          <div className="fh-reframe" aria-hidden="true">
            <div className="fh-reframe__wide">
              <img src={IMG.reframe} alt="" />
              <span>16:9</span>
            </div>
            <div className="fh-reframe__tall">
              <img src={IMG.reframe} alt="" />
              <span>9:16</span>
            </div>
          </div>
        </article>
        <article className="fh-card fh-card--wide" data-in>
          <h3>Looks & Filters</h3>
          <p>Cinematic colour presets, applied in one click and fine-tuned to taste.</p>
          <div className="fh-looks">
            {[
              [IMG.looks, 'none'],
              [IMG.looks, 'saturate(1.5) contrast(1.1)'],
              [IMG.looks, 'sepia(.35) contrast(1.1) saturate(.85)'],
            ].map(([src, f], i) => (
              <figure key={i}>
                <img src={src} alt="" style={{ filter: f }} />
                <figcaption>{['Original', 'Vivid', 'Film'][i]}</figcaption>
              </figure>
            ))}
          </div>
        </article>
        <article className="fh-card fh-card--wide" data-in style={{ '--d': '80ms' }}>
          <h3>Titles & Lower Thirds</h3>
          <p>Animated titles, lower thirds and text effects that make every frame feel produced.</p>
          <div className="fh-titlecard">
            <img src={IMG.lowerThird} alt="" style={{ objectPosition: "center 15%" }} />
            <div className="fh-lower">
              <b>Your Name Here</b>
              <span>Director · Your Channel</span>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- gallery */

// Singers, pianists and athletes — free-licence Unsplash photos.
const GALLERY = [
  [UNS('1744060204728-f68e434a3edf', 800), 'tall'],
  [UNS('1513883049090-d0b7439799bf', 800), ''],
  [UNS('1644984785609-676ed703333e', 800), 'tall'],
  [UNS('1593341646782-e0b495cff86d', 800), ''],
  [UNS('1769755013274-09bcb0ff5038', 800), 'tall'],
  [UNS('1715610258704-e8f9f5710fe0', 800), ''],
  [UNS('1552422535-c45813c61732', 800), ''],
  [UNS('1722087642932-9b070e9a066e', 800), 'tall'],
  [UNS('1486425091969-f62210f08a26', 800), ''],
];

function Gallery() {
  return (
    <section className="fh-sec" aria-labelledby="fh-gal-title">
      <header className="fh-head" data-in>
        <h2 id="fh-gal-title" className="fh-grad">
          Every Shot, Graded
          <br />
          To Look Its Best
        </h2>
      </header>
      <div className="fh-gallery">
        {[0, 1, 2].map((col) => (
          <div key={col} className="fh-gallery__col">
            {GALLERY.filter((_, i) => i % 3 === col).map(([src, size], i) => (
              <figure key={src} className={`fh-gallery__item ${size ? 'is-tall' : ''}`} data-in style={{ '--d': `${i * 70}ms` }}>
                <img src={src} alt="" loading="lazy" />
              </figure>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- comparison */

const COMPARE = [
  ['Cost', 'A free-forever plan; paid plans from ₹99 / $1.49 a month — no hidden fees, no auto-renewal.', 'Professional desktop suites usually mean costly licences or subscriptions.'],
  ['Setup', 'Runs in your browser or the FLARE EDIT app for Windows — open it and start editing.', 'Large installs, frequent updates and demanding hardware requirements.'],
  ['Privacy', 'Your footage is edited on your device and never uploaded to our servers.', 'Many online editors upload your media to their cloud to process it.'],
  ['Editing', 'Timeline, colour, audio, titles and AI tools in one place — no switching apps.', 'Separate tools for editing, colour, captions and audio clean-up.'],
  ['Learning', 'Clean, guided tools that feel familiar from the first click.', 'Steep learning curves and complex interfaces.'],
];

function Compare() {
  return (
    <section className="fh-sec" aria-labelledby="fh-cmp-title">
      <div className="fh-panel">
        <header className="fh-head" data-in>
          <span className="fh-kicker">FLARE EDIT vs. traditional editing</span>
          <h2 id="fh-cmp-title">Smarter, Faster, and More Affordable Video Editing</h2>
        </header>
        <div className="fh-cmp" data-in>
          <div className="fh-cmp__head">
            <span />
            <b>
              <img src="/brand/flare-edit-icon-64.png" alt="" width="22" height="22" /> FLARE EDIT
            </b>
            <b className="is-muted">Traditional Video Editing</b>
          </div>
          {COMPARE.map(([k, a, b]) => (
            <div key={k} className="fh-cmp__row">
              <span>{k}</span>
              <p>
                <Check />
                {a}
              </p>
              <p className="is-muted">
                <Cross />
                {b}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- pricing */

const TIER = { free: 1, plus: 2, pro: 3, ultra: 4 };
const PLAN_ICON = { free: 'film', plus: 'sparkle', pro: 'layers', ultra: 'aiChip' };

/**
 * One plan card. Paid plans show their lowest monthly price (the 48-month plan) with the regular
 * 1-month price struck through and the genuine saving, and say plainly that the 48 months are billed
 * once upfront. "Choose" opens the checkout, where any duration (1, 10, 20 or 48 months) can be picked.
 */
function Plan({ v, cur, i }) {
  const toast = useToast();
  const paid = TIER[v.id] > 1;
  const hot = v.featured;
  const best = BEST_PERIOD;
  const months = MONTHS[best];
  const deal = paid ? dealIn(v.id, best, cur) : null;
  const bonus = paid && BONUS_DAYS[v.id] > 0;
  const freeYear = v.id === 'plus' && offerOpen(); // launch offer: new accounts get PLUS free for their first year (until 31 Dec)
  const start = () => {
    if (freeYear) {
      toast('PLUS free for 1 year', 'Create your account, then claim PLUS free for 365 days from your dashboard — no card needed.');
      window.location.href = '/account.html?view=signup';
      return;
    }
    if (!paid) {
      toast(`Opening ${versionName(v)}…`, 'Free forever — sign in to start creating.');
      window.location.href = '/editor.html';
      return;
    }
    toast(`Opening checkout…`, `${v.edition} — choose 1, 10, 20 or 48 months.`);
    window.location.href = checkoutUrl(v.id, best, cur);
  };
  return (
    <article className={`fh-plan ${hot ? 'is-hot' : ''}`} data-in style={{ '--d': `${i * 80}ms` }} aria-labelledby={`fh-plan-${v.id}`}>
      <div className="fh-plan__top">
        <div className="fh-plan__row">
          <span className="fh-plan__icon">
            <Icon name={PLAN_ICON[v.id]} size={18} strokeWidth={1.6} />
          </span>
          {hot && <span className="fh-plan__flag">★ Best value</span>}
          {freeYear ? <span className="fh-plan__flag fh-plan__flag--promo">Free for 1 year</span> : bonus && <span className="fh-plan__flag fh-plan__flag--promo">+1 year free</span>}
        </div>
        <h3 id={`fh-plan-${v.id}`}>{v.suffix || 'FREE'}</h3>
        <p>{v.desc}</p>
        {freeYear ? (
          <>
            <div className="fh-plan__was">
              <s>{fmtIn(perMonthIn(v.id, 'm1', cur), cur)}/month</s>
              <em>1st year free</em>
            </div>
            <div className="fh-plan__price">
              <strong>{cur === 'INR' ? '₹0' : '$0'}</strong>
              <span>/first year</span>
            </div>
            <small className="fh-plan__note">
              Every new account can claim PLUS free for 365 days from the dashboard — no card, nothing charged. Afterwards from {fmtIn(perMonthIn(v.id, best, cur), cur)}/month with the {months}-month plan, plus 1 extra year free.
            </small>
          </>
        ) : paid ? (
          <>
            <div className="fh-plan__was">
              <s>{fmtIn(perMonthIn(v.id, 'm1', cur), cur)}</s>
              {deal && <em>Save {deal.pct}%</em>}
            </div>
            <div className="fh-plan__price">
              <strong>{fmtIn(perMonthIn(v.id, best, cur), cur)}</strong>
              <span>/month</span>
            </div>
            <small className="fh-plan__note">
              With the {months}-month plan: {fmtIn(priceIn(v.id, best, cur), cur)} billed once upfront{cur === 'INR' ? ' (incl. GST)' : ''}.
              {bonus ? ' Plus 1 extra year free.' : ''} Shorter plans from 1 month. Never auto-renews.
            </small>
          </>
        ) : (
          <>
            <div className="fh-plan__was" aria-hidden="true">
              <s>&nbsp;</s>
            </div>
            <div className="fh-plan__price">
              <strong>{cur === 'INR' ? '₹0' : '$0'}</strong>
              <span>/forever</span>
            </div>
            <small className="fh-plan__note">Free forever · no card needed</small>
          </>
        )}
      </div>
      <ul className="fh-plan__list">
        {v.features.map((f) => (
          <li key={f}>
            <Check />
            {f}
          </li>
        ))}
        {v.locked?.map((f) => (
          <li key={f} className="is-locked">
            <Check muted />
            {f}
          </li>
        ))}
      </ul>
      <button className={`fh-btn fh-btn--block ${hot ? 'fh-btn--grad' : 'fh-btn--dark'}`} onClick={start}>
        <Roll>{freeYear ? 'Get PLUS free' : paid ? `Choose ${v.suffix}` : 'Start free'}</Roll>
      </button>
    </article>
  );
}

function Pricing() {
  const [cur, setCur] = useState(payCurrency);
  const pick = (c) => (setCur(c), setPayCurrency(c));
  return (
    <section className="fh-sec" id="pricing" aria-labelledby="fh-price-title">
      <header className="fh-head" data-in>
        <h2 id="fh-price-title" className="fh-grad">
          Flexible plans for growth
        </h2>
        <p>Simple, honest pricing. Start free — the longer you choose, the less you pay each month.</p>
      </header>
      <div className="fh-switches" data-in>
        <div className="fh-switch" role="tablist" aria-label="Currency">
          {['INR', 'USD'].map((k) => (
            <button key={k} role="tab" aria-selected={cur === k} className={cur === k ? 'is-on' : ''} onClick={() => pick(k)} title={PAY_METHODS[k]}>
              {k === 'USD' ? 'USD $' : 'INR ₹'}
            </button>
          ))}
        </div>
      </div>
      <div className="fh-plans">
        {VERSIONS.map((v, i) => (
          <Plan key={v.id} v={v} i={i} cur={cur} />
        ))}
      </div>
      <p className="fh-plans__note" data-in>
        Monthly prices shown are for the 48-month plan, paid once upfront. 1, 10 and 20-month plans are also available at checkout. PLUS and PRO
        include 1 extra year free. Secure checkout by Razorpay · {PAY_METHODS[cur]} · no auto-renewal ·{' '}
        <LegalLink slug="billing">Billing Policy</LegalLink> · <LegalLink slug="refunds">Refund Policy</LegalLink>
      </p>
    </section>
  );
}

/* -------------------------------------------------------------------- FAQ */

const FAQ = {
  General: [
    ['What is FLARE EDIT?', 'FLARE EDIT is a video editor by FLAMESONE. It gives you a multi-track timeline, transitions, titles, colour grading, audio tools and AI tools — in your browser or in the FLARE EDIT app for Windows.'],
    ['Do I need editing experience?', 'No. Drag clips onto the timeline, pick a look, add a title and export. When you want more control, keyframes, masks, curves and colour wheels are there.'],
    ['Do I need a powerful computer?', 'FLARE EDIT runs in a modern browser (Chrome or Edge recommended) and uses your graphics hardware for smooth playback and fast exports.'],
    ['What can I export?', '720p and 1080p HD export on every plan, 2K export with FLARE EDIT PRO, and 4K, 8K and 10K export with FLARE EDIT ULTRA. There is no watermark on any plan.'],
  ],
  'Plans & Payment': [
    ['Is there a free plan?', 'Yes. FLARE EDIT (Free) is free forever with no card needed. During “V2 – Free for 1 Year”, every account also gets FLARE EDIT PLUS free until the date shown on this page.'],
    ['How do payments work?', 'Every new account can claim FLARE EDIT PLUS free for its first year from the dashboard — no card needed. Payments for PRO and ULTRA (or PLUS after the free year) are one-time and processed securely by Razorpay — in USD with international cards, or in INR with UPI, cards, net banking and wallets. You choose 1, 10, 20 or 48 months and pay once upfront — the longer the period, the lower the monthly price. PLUS and PRO purchases include 1 extra year free. Nothing renews automatically.'],
    ['Will I be charged automatically?', 'Never. Plans do not auto-renew. We remind you before a plan ends, and you choose whether to renew.'],
    ['Can I get a refund?', 'See the Refund & Cancellation Policy for the details that apply to your purchase.'],
  ],
  'Windows App': [
    ['Is there a desktop app?', 'Yes — FLARE EDIT for Windows 10 and 11 (64-bit). It uses the same account and plan as the website and updates itself when a new version is out.'],
    ['Do my projects sync between devices?', 'Projects are saved on the device you edit on (your browser’s storage or the Windows app), not in the cloud. Keep your own copies of important footage.'],
  ],
  Privacy: [
    ['Is my footage uploaded?', 'No. Your videos, photos and audio are edited on your own device. FLARE EDIT’s AI tools run on your device too.'],
    ['What data do you keep?', 'Your account details, plan and payment records. The Privacy Policy explains everything we process and why.'],
  ],
};

function Faq() {
  const cats = Object.keys(FAQ);
  const [cat, setCat] = useState(0);
  const [open, setOpen] = useState(0);
  return (
    <section className="fh-sec" id="faq" aria-labelledby="fh-faq-title">
      <header className="fh-head" data-in>
        <h2 id="fh-faq-title" className="fh-grad">
          Frequently asked questions
        </h2>
        <p>Helpful answers for a smoother experience</p>
      </header>
      <div className="fh-tabs fh-tabs--faq" role="tablist" aria-label="Question topics" data-in>
        {cats.map((c, i) => (
          <button key={c} role="tab" aria-selected={cat === i} className={cat === i ? 'is-on' : ''} onClick={() => (setCat(i), setOpen(0))}>
            {c}
          </button>
        ))}
        <span className="fh-tabs__bar" style={{ '--i': cat, '--n': cats.length }} />
      </div>
      <div className="fh-faq">
        {FAQ[cats[cat]].map(([q, a], i) => (
          <div key={q} className={`fh-faq__item ${open === i ? 'is-open' : ''}`}>
            <button aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
              <span className={open === i ? 'fh-grad' : ''}>
                {i + 1}. {q}
              </span>
              <i aria-hidden="true" />
            </button>
            <div className="fh-faq__a">
              <p>{a}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- footer */

function Footer() {
  const enter = useEnter();
  const cols = [
    [
      'Quick Links',
      [
        ['How It Works', () => go('how')],
        ['Features', () => go('features')],
        ['AI Tools', () => go('tools')],
        ['Pricing', () => go('pricing')],
        ['Open Editor', enter],
      ],
    ],
    [
      'Account',
      [
        ['Sign In', '/account.html?view=signin'],
        ['Create Account', '/account.html?view=signup'],
        ['Dashboard', '/account.html?view=dashboard'],
        ['Reset Password', '/account.html?view=forgot'],
      ],
    ],
    [
      'Resources',
      [
        ['FAQ', () => go('faq')],
        ...(WINDOWS_DOWNLOAD.url && !isDesktop() ? [['Windows App', WINDOWS_DOWNLOAD.url]] : []),
        ['Contact Support', 'mailto:flamesoneofficial@gmail.com?subject=FLARE%20EDIT%20support'],
      ],
    ],
    ['Legal', DOCS.map((d) => [d.short || d.title, legalHref(d.slug)])],
  ];
  return (
    <footer className="fh-footer">
      <div className="fh-footer__grid">
        <div className="fh-footer__brand">
          <span className="fh-footer__logo">
            <img src="/brand/flare-edit-icon-64.png" alt="" width="36" height="36" />
            FLARE EDIT
          </span>
          <b>Cinematic Video Editor by FLAMESONE</b>
          <p>Cut, grade, caption and export studio-quality videos in your browser or on Windows — your footage stays on your device.</p>
        </div>
        {cols.map(([title, links]) => (
          <nav key={title} className="fh-footer__col" aria-label={title}>
            <h4>{title}</h4>
            <ul>
              {links.map(([l, a]) => (
                <li key={l}>{typeof a === 'string' ? <a href={a}>{l}</a> : <button onClick={a}>{l}</button>}</li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="fh-footer__base">
        <span>© {new Date().getFullYear()} FLAMESONE. All rights reserved.</span>
        <span>Secure payments by Razorpay</span>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------- page */

/* ------------------------------------------------------------- WhatsApp channel */
const WHATSAPP_CHANNEL = 'https://whatsapp.com/channel/0029VbCyK7lFHWq8gndYqX0o';

/** The WhatsApp logo (glyph), drawn as an SVG so it stays sharp at any size. */
function WhatsAppLogo({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z"
      />
    </svg>
  );
}

/** Under the launch countdown: "Join our WhatsApp channel" — free PRO & ULTRA plan codes and discount coupons are shared there. */
function WhatsAppStrip() {
  return (
    <a className="fh-wa" href={WHATSAPP_CHANNEL} target="_blank" rel="noopener noreferrer" data-in style={{ '--d': '30ms' }}>
      <span className="fh-wa__brand" aria-hidden="true">
        <span className="fh-wa__logo fh-wa__logo--flare">
          <img src="/brand/flare-edit-logo-96.png" alt="" width="26" height="26" />
        </span>
        <span className="fh-wa__plus">+</span>
        <span className="fh-wa__logo fh-wa__logo--wa">
          <WhatsAppLogo size={22} />
        </span>
      </span>
      <span className="fh-wa__copy">
        <small>Official FLARE EDIT WhatsApp Channel</small>
        <b>
          Get <em>FREE PRO &amp; ULTRA</em> plan codes + discount coupons
        </b>
      </span>
      <span className="fh-wa__btn">
        <WhatsAppLogo size={18} />
        Join on WhatsApp
      </span>
    </a>
  );
}

/** Small floating WhatsApp button (bottom-right) on the landing page. */
function WhatsAppFloat() {
  return (
    <a className="fh-wa-float" href={WHATSAPP_CHANNEL} target="_blank" rel="noopener noreferrer" aria-label="Join the FLARE EDIT WhatsApp channel for free PRO & ULTRA codes and discount coupons">
      <WhatsAppLogo size={28} />
      <span className="fh-wa-float__tip">Free PRO &amp; ULTRA codes + coupons</span>
    </a>
  );
}

export default function Home() {
  const root = useRef(null);
  useAppear(root);
  useEffect(() => {
    document.body.classList.add('fh-body');
    return () => document.body.classList.remove('fh-body');
  }, []);
  return (
    <div className="fh" ref={root}>
      <Nav />
      <main>
        <Hero />
        <Band />
        <EditorShot />
        <Steps />
        <LookDemo />
        <Tools />
        <Cta title={<>Ready to bring your story to life on video?</>} img={IMG.ctaOne} />
        <FeatureTabs />
        <Bento />
        <Gallery />
        <Compare />
        <Cta title={<>Create more. Stress less.</>} img={IMG.ctaTwo} sub="Begin your next project with FLARE EDIT today — free forever, no card needed." />
        <Pricing />
        <Faq />
      </main>
      <Footer />
      <WhatsAppFloat />
    </div>
  );
}
