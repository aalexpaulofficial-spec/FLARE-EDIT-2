import { useRef, useState, useSyncExternalStore } from 'react';
import { useUI, setUI, toast } from '../store.js';
import { startRecording, recorderSupported, screenSupported } from '../v2/recorder.js';
import {
  getBrand, setBrand, subscribeBrand, loadLogo, addLogoToVideo, addBrandTitle, LOGO_SPOTS, BRAND_FONTS,
  STARTER_TEMPLATES, TEMPLATE_CATS, applyStarterTemplate, bgColor,
} from '../v2/studio.js';
import { CLOUD_FEATURES, COMING_SOON_AI, COMING_SOON_APPS } from '../v2/roadmap.js';
import { tier } from '../actions.js';
import { canUse } from '../features.js';

/* Photos: Unsplash License (free for commercial use) — credits in /public/fx-demo/CREDITS.txt. */
const PH = (n) => `/fx-demo/${n}.jpg`;
const useBrand = () => useSyncExternalStore(subscribeBrand, getBrand);

const Ico = ({ children }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);
const ICONS = {
  screen: (
    <>
      <rect x="2.5" y="4" width="19" height="13" rx="2" />
      <path d="M8 20.5h8M12 17v3.5" />
    </>
  ),
  camera: (
    <>
      <rect x="2.5" y="6" width="13" height="12" rx="2.5" />
      <path d="m15.5 10.5 6-3.5v10l-6-3.5" />
    </>
  ),
  both: (
    <>
      <rect x="2.5" y="4" width="19" height="13" rx="2" />
      <circle cx="16.5" cy="12.5" r="3" />
      <path d="M8 20.5h8" />
    </>
  ),
};

/** Collapsible section in the AI Tools style (dot · condensed caps title · plan tag · chevron). */
function Section({ id, title, tag, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`aix-sec sx-sec ${open ? 'is-open' : ''}`} id={id}>
      <header className="aix-sec__head">
        <i className="aix-dot is-on" aria-hidden="true" />
        <button type="button" className="aix-sec__title" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="aix-sec__name">{title}</span>
          {tag && <span className={`sx-tag sx-tag--${tag.toLowerCase().replace(/\s+/g, '')}`}>{tag}</span>}
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 10l4-4 4 4" />
          </svg>
        </button>
      </header>
      {open && <div className="aix-sec__body">{children}</div>}
    </section>
  );
}

/** Photo hero card: licensed photo, dark cinematic grade, eyebrow + condensed caps headline. */
function Hero({ photo, kicker, title, chip, children }) {
  return (
    <div className="sx-hero" style={{ backgroundImage: `url(${photo})` }}>
      <span className="sx-hero__shade" aria-hidden="true" />
      <div className="sx-hero__top">
        <span className="sx-hero__kicker">{kicker}</span>
        {chip && <span className="sx-hero__chip">{chip}</span>}
      </div>
      <strong className="sx-hero__title">{title}</strong>
      {children}
    </div>
  );
}

function Switch({ on, onChange, label }) {
  return <button type="button" role="switch" aria-checked={!!on} aria-label={label} className={`aix-switch ${on ? 'is-on' : ''}`} onClick={() => onChange(!on)} />;
}

function Recorder() {
  const [mic, setMic] = useState(true);
  const rec = useUI((u) => u.v2rec);
  const busy = !!rec;
  const modes = [
    { id: 'screen', name: 'Screen', sub: 'Screen, window or tab', photo: PH('editing-desk'), ok: screenSupported() },
    { id: 'camera', name: 'Webcam', sub: 'Just you on camera', photo: PH('people-smile'), ok: recorderSupported() },
    { id: 'both', name: 'Screen + Cam', sub: 'Your face in a bubble', photo: PH('vlogger'), ok: screenSupported() },
  ];
  return (
    <Section id="fe-recorder" title="Recorder" tag="Free">
      <Hero photo={PH('vlogger')} kicker="Screen · Webcam · Mic" title="Record anything" />
      <div className="sx-modes">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            className="sx-mode"
            style={{ backgroundImage: `url(${m.photo})` }}
            disabled={busy || !m.ok}
            onClick={() => startRecording({ mode: m.id, mic })}
            title={m.ok ? m.sub : 'Not supported in this browser'}
          >
            <span className="sx-mode__shade" aria-hidden="true" />
            <span className="sx-mode__ico">
              <Ico>{ICONS[m.id]}</Ico>
            </span>
            <b>{m.name}</b>
            <small>{m.sub}</small>
          </button>
        ))}
      </div>
      <div className="sx-line">
        <span>Microphone</span>
        <Switch on={mic} onChange={setMic} label="Microphone on/off" />
      </div>
      <p className="aix-note">A 3-second countdown, then recording starts. Stop from the red bar — the video lands in your Project Folder.</p>
    </Section>
  );
}

function Teleprompter() {
  const on = useUI((u) => !!u.v2prompter);
  return (
    <Section id="fe-teleprompter" title="Teleprompter" tag="Free">
      <Hero photo={PH('news-studio')} kicker="Script · Speed · Mirror" title="Read as you record" />
      <div className="sx-line" data-search-target="teleprompter">
        <span>Show teleprompter</span>
        <Switch on={on} onChange={(v) => setUI({ v2prompter: v })} label="Teleprompter on/off" />
      </div>
      <p className="aix-note">Floats above the editor near your webcam, so your eyes stay on the lens.</p>
    </Section>
  );
}

function BrandKit() {
  const b = useBrand();
  const file = useRef(null);
  const locked = !canUse(tier(), 'brandKit');
  const [spot, setSpot] = useState('tr');
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      await loadLogo(f);
    } catch (err) {
      toast('Logo not added', err.message, 'error');
    }
  };
  return (
    <Section id="fe-brand-kit" title="Brand Kit" tag={locked ? 'PLUS' : null}>
      {/* Live preview of the brand on a licensed photo */}
      <div className="sx-brand" style={{ backgroundImage: `url(${PH('studio-neon-set')})` }}>
        <span className="sx-hero__shade" aria-hidden="true" />
        <span className="sx-brand__tint" style={{ background: `linear-gradient(135deg, ${b.primary}66, ${b.secondary}55)` }} aria-hidden="true" />
        <button type="button" className="sx-brand__logo" onClick={() => file.current?.click()} title="Upload your logo — a PNG with a transparent background looks best">
          {b.logo ? <img src={b.logo} alt="Your logo" /> : <span>+ Logo</span>}
        </button>
        <div className="sx-brand__txt" style={{ fontFamily: b.font, color: b.text }}>
          <strong>{b.name || 'Your brand'}</strong>
          <small>{b.tagline || 'Your tagline'}</small>
        </div>
        <div className="sx-brand__dots" aria-hidden="true">
          <i style={{ background: b.primary }} />
          <i style={{ background: b.secondary }} />
          <i style={{ background: b.text }} />
        </div>
      </div>
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={pick} />
      <div className="sx-fields">
        <input className="sx-input" placeholder="Brand or channel name" value={b.name} maxLength={40} onChange={(e) => setBrand({ name: e.target.value })} />
        <input className="sx-input" placeholder="Tagline (optional)" value={b.tagline} maxLength={60} onChange={(e) => setBrand({ tagline: e.target.value })} />
        <div className="sx-colors">
          {[
            ['primary', 'Main'],
            ['secondary', 'Second'],
            ['text', 'Text'],
          ].map(([k, lab]) => (
            <label key={k} className="sx-color" title={`${lab} colour`}>
              <input type="color" value={b[k]} onChange={(e) => setBrand({ [k]: e.target.value })} />
              <span style={{ background: b[k] }} />
              {lab}
            </label>
          ))}
          <select className="sx-input sx-input--font" value={b.font} onChange={(e) => setBrand({ font: e.target.value })} aria-label="Brand font" style={{ fontFamily: b.font }}>
            {BRAND_FONTS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="sx-logo-row">
        <button type="button" className="aix-go aix-go--sm" disabled={!b.logo} onClick={() => addLogoToVideo(spot)}>
          Add logo to video
        </button>
        <select className="sx-input sx-input--sm" value={spot} onChange={(e) => setSpot(e.target.value)} aria-label="Logo position">
          {LOGO_SPOTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="sx-two">
        <button type="button" className="aix-ghost" onClick={() => addBrandTitle('title')}>
          Brand title
        </button>
        <button type="button" className="aix-ghost" onClick={() => addBrandTitle('lower')}>
          Name lower third
        </button>
      </div>
    </Section>
  );
}

function Templates() {
  const b = useBrand();
  const [cat, setCat] = useState('All');
  const T = tier();
  const list = STARTER_TEMPLATES.filter((t) => cat === 'All' || t.cat === cat);
  const fill = (s) => (s.split('\n')[0] || '').replaceAll('{brand}', b.name || 'YOUR BRAND').replaceAll('{tagline}', b.tagline || '');
  return (
    <Section id="fe-templates" title="Templates">
      <div className="aix-seg sx-seg" role="tablist">
        {TEMPLATE_CATS.map((c) => (
          <button key={c} type="button" role="tab" aria-selected={cat === c} className={cat === c ? 'is-on' : ''} onClick={() => setCat(c)}>
            {c === 'Shorts & Reels' ? 'Reels' : c}
          </button>
        ))}
      </div>
      <div className="sx-tpls">
        {list.map((t) => (
          <button key={t.id} type="button" className="sx-tpl" onClick={() => applyStarterTemplate(t.id)} title={`Add “${t.name}” (${t.aspect}) at the playhead`}>
            <span className="sx-tpl__img" style={{ backgroundImage: `url(${t.thumb})` }}>
              <span className="sx-tpl__tint" style={{ background: `linear-gradient(160deg, ${bgColor(t)}aa, rgba(8,8,12,0.55) 70%)` }} aria-hidden="true" />
              <em className="sx-tpl__ar">{t.aspect}</em>
              {t.tier > T && <i className="sx-tpl__lock">PLUS</i>}
              <span className="sx-tpl__words" style={{ fontFamily: b.font, color: t.layers[0].role === 'accent' ? b.primary : '#fff' }}>
                {fill(t.layers[0].content)}
              </span>
            </span>
            <b>{t.name}</b>
            <small>
              {t.cat} · {t.dur}s
            </small>
          </button>
        ))}
      </div>
      <p className="aix-note">Each template adds a sample photo, your brand tint and titles — drop your own clip on top or replace the photo. Photos: Unsplash License.</p>
    </Section>
  );
}

function Roadmap({ items }) {
  return (
    <div className="sx-soon">
      {items.map((x) => (
        <div key={x.id} className="sx-soon__card">
          {x.photo ? (
            <span className="sx-soon__img" style={{ backgroundImage: `url(${x.photo})` }} aria-hidden="true" />
          ) : (
            <span className="sx-soon__mono" aria-hidden="true">
              {x.icon}
            </span>
          )}
          <span className="sx-soon__txt">
            <span className="aix-soon__badge sx-soon__badge">Coming soon</span>
            <b>{x.name}</b>
            <small>{x.desc}</small>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Studio (App V2): Recorder · Teleprompter · Brand Kit · Templates · Cloud & Team · Coming soon. */
export default function StudioPanel() {
  return (
    <div className="panel panel--ai aix sx">
      <section className="aix-card">
        <header className="aix-head sx-head">
          <h2>Studio</h2>
          <span className="aix-soon__badge">New in V2</span>
        </header>
        <p className="sx-lead">Record, brand and start videos faster — everything runs on this device.</p>
      </section>
      <div className="aix-tools">
        <Recorder />
        <Teleprompter />
        <BrandKit />
        <Templates />
        <Section id="fe-cloud" title="Cloud & Team" defaultOpen>
          <Roadmap items={CLOUD_FEATURES} />
        </Section>
        <Section id="fe-coming-soon" title="Coming soon" defaultOpen>
          <Roadmap items={COMING_SOON_AI} />
          <span className="sx-sub">Apps</span>
          <Roadmap items={COMING_SOON_APPS} />
        </Section>
      </div>
    </div>
  );
}
