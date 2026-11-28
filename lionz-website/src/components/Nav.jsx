import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';
import { scrollToId } from '../lib/scroll.js';
import { useToast } from './Toast.jsx';
import './Nav.css';

const LINKS = [
  { label: 'FLARE EDIT', target: 'top' },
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
    toast('Opening FLARE EDIT…', 'Plans from $10 · ₹880 — choose yours in the editor.');
    window.location.href = '/editor.html';
  };

  return (
    <header className={`nav ${scrolled ? 'nav--scrolled' : ''} ${open ? 'nav--open' : ''}`}>
      <nav className="nav__bar" aria-label="Primary">
        <button className="nav__brand" onClick={() => go('top')} aria-label="FLAMESONE — back to top">
          FLAMESONE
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

        <button className="btn btn--light btn--sm nav__cta" onClick={enterEditor}>
          Enter Editor
        </button>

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
        <button className="btn btn--light btn--sm" onClick={enterEditor}>
          Enter Editor
        </button>
      </div>
    </header>
  );
}
