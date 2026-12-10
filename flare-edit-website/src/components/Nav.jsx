import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { scrollToId } from '../lib/scroll.js';
import { useToast } from './Toast.jsx';
import './Nav.css';

/**
 * true only while Supabase Auth confirms a live session (verified with getUser, re-checked on focus,
 * auth events and every minute) — never from browser storage alone. Supabase loads lazily so the
 * landing page stays light; until it answers, Sign In / Sign Up show.
 */
function useSignedIn() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    let unsub = () => {};
    let dead = false;
    import('../lib/supabase.js').then(({ watchAuth }) => {
      if (dead) return;
      unsub = watchAuth((s) => setSignedIn(!!s));
    });
    return () => {
      dead = true;
      unsub();
    };
  }, []);
  return signedIn;
}

const LINKS = [
  { label: 'Home', target: 'top' },
  { label: 'Features', target: 'features' },
  { label: 'Versions', target: 'versions' },
  { label: 'Creative Tools', target: 'tools' },
];

// Order in which the targets appear on the page, for scroll-spy.
const SPY_ORDER = ['top', 'versions', 'tools', 'features'];

export default function Nav() {
  const [active, setActive] = useState('top');
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const signedIn = useSignedIn();

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
      const probe = window.innerHeight * 0.4;
      let current = 'top';
      for (const id of SPY_ORDER) {
        if (id === 'top') continue;
        const r = document.getElementById(id)?.getBoundingClientRect();
        if (!r || r.top > probe) continue;
        // "Features" only while the feature grid itself spans the probe line.
        if (id === 'features' && r.bottom < probe) continue;
        current = id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const go = (target) => {
    setOpen(false);
    scrollToId(target);
  };

  const enterEditor = () => {
    setOpen(false);
    toast('Opening FLARE EDIT…', 'Start free — PLUS from $1.49, PRO from $2.99 and ULTRA from $6.99 a month (48-month plans), with 1 extra year free on PLUS and PRO.');
    window.location.href = '/editor.html';
  };
  const to = (url) => {
    setOpen(false);
    window.location.href = url;
  };
  const authButtons = (cls) =>
    signedIn ? (
      <>
        <button className={`btn btn--glass btn--sm ${cls}`} onClick={() => to('/account.html?view=dashboard')}>
          Dashboard
        </button>
        <button className={`btn btn--light btn--sm ${cls}`} onClick={enterEditor}>
          Enter Editor
        </button>
      </>
    ) : (
      <>
        <button className={`btn btn--glass btn--sm ${cls}`} onClick={() => to('/account.html?view=signin')}>
          Sign In
        </button>
        <button className={`btn btn--light btn--sm ${cls}`} onClick={() => to('/account.html?view=signup')}>
          Sign Up
        </button>
      </>
    );

  return (
    <header className={`nav ${scrolled ? 'nav--scrolled' : ''} ${open ? 'nav--open' : ''}`}>
      <nav className="nav__bar" aria-label="Primary">
        <button className="nav__brand" onClick={() => go('top')} aria-label="FLARE EDIT — back to top">
          <img className="nav__logo" src="/brand/flare-edit-icon-64.png" alt="" width="26" height="26" />
          FLARE EDIT
        </button>

        <ul className="nav__links">
          {LINKS.map((l) => (
            <li key={l.label}>
              <button className={`nav__link ${active === l.target ? 'is-active' : ''}`} onClick={() => go(l.target)}>
                {l.label}
              </button>
            </li>
          ))}
        </ul>

        <div className="nav__auth">{authButtons('nav__cta')}</div>

        <button className="nav__toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Toggle menu">
          <Icon name={open ? 'close' : 'menu'} size={20} />
        </button>
      </nav>

      <div className="nav__sheet" hidden={!open}>
        {LINKS.map((l) => (
          <button key={l.label} className={`nav__sheet-link ${active === l.target ? 'is-active' : ''}`} onClick={() => go(l.target)}>
            {l.label}
          </button>
        ))}
        <div className="nav__sheet-auth">{authButtons('')}</div>
      </div>
    </header>
  );
}
