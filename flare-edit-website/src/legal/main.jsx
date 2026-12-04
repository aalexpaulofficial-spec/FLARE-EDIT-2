import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DOCS, docBySlug, legalHref, EFFECTIVE, UPDATED, CONTACT, SITE, OWNER } from './docs.js';
import { isDesktop, installDesktopLinks } from '../lib/platform.js';
import './legal.css';

/** /legal/<slug> on the website (Vercel rewrite) or /legal.html?doc=<slug> (app, local preview). */
function currentSlug() {
  const q = new URLSearchParams(location.search).get('doc');
  const m = location.pathname.match(/^\/legal\/([a-z-]+)\/?$/);
  const slug = q || m?.[1];
  return docBySlug(slug) ? slug : 'privacy';
}

/** Renders [[…]] as a highlighted "to confirm" marker. */
function Text({ children }) {
  const parts = String(children).split(/\[\[(.+?)\]\]/g);
  return parts.map((p, i) =>
    i % 2 ? (
      <mark key={i} className="lg-confirm" title="To be confirmed by FLAMESONE">
        {p}
      </mark>
    ) : (
      p
    ),
  );
}

function Block({ item }) {
  if (typeof item === 'string')
    return (
      <p>
        <Text>{item}</Text>
      </p>
    );
  return (
    <ul>
      {item.list.map((li, i) => (
        <li key={i}>
          <Text>{li}</Text>
        </li>
      ))}
    </ul>
  );
}

/** Windows app: this page is open in its own small "legal" window (see openLegal in platform.js). */
const inLegalWindow = () => isDesktop() && String(window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label || '').startsWith('legal-');

async function closeWindow() {
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().close();
}

function Legal() {
  const desktop = isDesktop();
  const own = inLegalWindow();
  const [slug, setSlug] = useState(currentSlug);
  const doc = docBySlug(slug);

  useEffect(() => {
    document.title = `${doc.title} — FLARE EDIT by FLAMESONE`;
  }, [doc]);
  useEffect(() => {
    const onPop = () => setSlug(currentSlug());
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  const open = (e, s) => {
    e.preventDefault();
    history.pushState(null, '', legalHref(s, desktop));
    setSlug(s);
    scrollTo(0, 0);
  };

  return (
    <div className="lg">
      <header className="lg-top">
        {own ? (
          <span className="lg-brand">
            <img className="lg-logo" src="/brand/flare-edit-icon-64.png" alt="" width="28" height="28" />
            FLAMESONE <span>|</span> FLARE EDIT
          </span>
        ) : (
          <a className="lg-brand" href={desktop ? '/editor.html' : '/'}>
            <img className="lg-logo" src="/brand/flare-edit-icon-64.png" alt="" width="28" height="28" />
            FLAMESONE <span>|</span> FLARE EDIT
          </a>
        )}
        {own ? (
          <button type="button" className="lg-back" onClick={closeWindow}>
            Close
          </button>
        ) : (
          <a className="lg-back" href={desktop ? '/editor.html' : '/'}>
            {desktop ? 'Back to the editor' : 'Back to flareedit.com'}
          </a>
        )}
      </header>
      <div className="lg-wrap">
        <nav className="lg-nav" aria-label="Legal documents">
          <h2>Legal</h2>
          <ul>
            {DOCS.map((d) => (
              <li key={d.slug}>
                <a href={legalHref(d.slug, desktop)} aria-current={d.slug === slug ? 'page' : undefined} onClick={(e) => open(e, d.slug)}>
                  {d.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <main className="lg-doc">
          <p className="lg-kicker">FLARE EDIT by {OWNER}</p>
          <h1>{doc.title}</h1>
          <p className="lg-dates">
            Effective {EFFECTIVE} · Last updated {UPDATED}
          </p>
          <p className="lg-intro">
            <Text>{doc.intro}</Text>
          </p>
          {doc.sections.map((s) => (
            <section key={s.h}>
              <h2>{s.h}</h2>
              {s.body.map((b, i) => (
                <Block key={i} item={b} />
              ))}
            </section>
          ))}
          <aside className="lg-contact">
            <h2>Contact FLAMESONE</h2>
            <p>
              Legal, privacy, billing and support: <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
              <br />
              Website: <a href={SITE}>{SITE.replace('https://', '')}</a>
            </p>
          </aside>
        </main>
      </div>
      <footer className="lg-foot">© {new Date().getFullYear()} FLAMESONE. All rights reserved.</footer>
    </div>
  );
}

installDesktopLinks();
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Legal />
  </StrictMode>,
);
