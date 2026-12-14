import { useEffect, useRef } from 'react';
import { PLAN_NAME } from '../lib/account.js';
import './celebrate.css';

/** What each plan unlocks — shown on the congratulations screen (and in the matching email). */
export const PLAN_PERKS = {
  plus: ['Cinematic transitions', 'Premium animated titles & lower thirds', 'Advanced effects & filters', 'Keyframes, masks & colour grading', 'Speed controls & smart reframe', '4 video + 4 audio tracks'],
  pro: ['Everything in PLUS', 'Multi-layer compositing & advanced blend modes', 'Cinematic filters & colour tools', 'Professional audio tools', '2K (1440p) export', '8 video + 8 audio tracks'],
  ultra: ['The complete creative library', 'Every AI tool unlocked', 'AI Object Remover', 'Intelligent captions & smart reframing', '4K, 8K & 10K export', 'Unlimited video & audio tracks'],
};

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/**
 * Congratulations dialog: after claiming free PLUS, paying for a plan, renewing, or redeeming an access code.
 * `paid` is the line at the bottom naming exactly what was bought (plan, duration, amount, receipt).
 */
export default function Celebrate({ plan = 'plus', name, until, kind = 'paid', paid, onClose }) {
  const closeRef = useRef(null);
  useEffect(() => {
    closeRef.current?.focus();
    const k = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [onClose]);
  const planName = PLAN_NAME[plan] || 'FLARE EDIT';
  const who = name ? `, ${name}` : '';
  const eyebrow = kind === 'claim' ? `Congratulations${who}!` : kind === 'renewal' ? `Thank you for renewing${who}!` : kind === 'code' ? `Congratulations${who}!` : `Thank you for purchasing${who}!`;
  const lede =
    kind === 'renewal'
      ? 'More time to create — the new time was added on top of what you had left. Every tool below stays unlocked.'
      : 'Your next story deserves the big-screen treatment. Every cinematic tool below is now unlocked — go make something unforgettable.';
  const fine = paid || (kind === 'claim' ? 'No card, no charge. After the year you can stay on Free or choose a plan.' : 'Nothing renews automatically.');
  return (
    <div className={`fed-party fed-party--${plan}`} role="dialog" aria-modal="true" aria-labelledby="fed-party-t" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="fed-party__card">
        <div className="fed-party__burst" aria-hidden="true">
          {Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--i': i }} />)}
        </div>
        <img className="fed-party__logo" src="/brand/flare-edit-icon-180.png" alt="" width="68" height="68" />
        <span className="fed-party__eyebrow">{eyebrow}</span>
        <h2 id="fed-party-t">{planName} is yours</h2>
        <p className="fed-party__until">{until ? `${kind === 'claim' ? 'Free until' : 'Valid until'} ${fmtDate(until)}` : 'No expiry'}</p>
        <p className="fed-party__lede">{lede}</p>
        <ul className="fed-party__perks">
          {(PLAN_PERKS[plan] || PLAN_PERKS.plus).map((t) => (
            <li key={t}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              {t}
            </li>
          ))}
        </ul>
        <div className="fed-party__actions">
          <a className="fed-party__go" href={`/editor.html?v=${plan}`}>Start creating <span aria-hidden="true">→</span></a>
          <button ref={closeRef} className="fed-party__close" onClick={onClose}>Back to dashboard</button>
        </div>
        <small className="fed-party__fine">{fine}</small>
      </div>
    </div>
  );
}
