import { useState } from 'react';
import Reveal from '../Reveal.jsx';
import { LegalLink } from '../../legal/LegalLink.jsx';
import Icon from '../Icon.jsx';
import { useToast } from '../Toast.jsx';
import { VERSIONS, priceLabel, versionName } from '../../data/versions.js';

/**
 * Landing "Plans" section — reference design language. Plan data, prices and the
 * checkout routing are exactly the ones used before (src/data/versions.js, pricing.js):
 *   Free → /editor.html (sign-in enforced there), paid → /account.html?view=signup&buy=<id>.
 */
function PlanCard({ v, level, period }) {
  const price = priceLabel(v, period);
  const toast = useToast();
  const start = () => {
    toast(`Opening ${versionName(v)}…`, price.free ? 'Free forever — sign in to start creating.' : `${v.edition} · ${price.total} ${period === 'yearly' ? 'a year' : 'a month'} — secure checkout by Razorpay.`);
    window.location.href = price.free ? '/editor.html' : `/account.html?view=signup&buy=${v.id}&period=${period}`;
  };

  return (
    <article className={`lp-plan ${v.featured ? 'is-featured' : ''}`} aria-labelledby={`plan-${v.id}`}>
      <div className="lp-plan__top">
        <span className="lp-plan__meter" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={i <= level ? 'is-on' : ''} />
          ))}
        </span>
        <span className="lp-plan__tags">
          {!price.free && price.save > 0 && <span className="lp-plan__save">Save {price.save}%</span>}
          {v.featured && <span className="lp-plan__badge">Best value</span>}
        </span>
      </div>

      <h3 className="lp-plan__name" id={`plan-${v.id}`}>
        {v.base}
        {v.suffix && <span> {v.suffix}</span>}
      </h3>
      <p className="lp-plan__desc">{v.desc}</p>

      <div className="lp-plan__price">
        <span className="lp-plan__amount">{price.amount}</span>
        <span className="lp-plan__per">
          / {price.per}
          <small>{price.free ? 'No card needed' : 'Cards · UPI'}</small>
        </span>
      </div>
      <p className="lp-plan__bill">{price.free ? 'Free forever — no time limit' : price.note}</p>

      <button className={`lp-btn ${v.featured ? 'lp-btn--accent' : 'lp-btn--dark'} lp-plan__btn`} onClick={start}>
        {price.free ? 'Start free' : `Get ${v.suffix}`}
        <Icon name="arrowRight" size={15} strokeWidth={1.9} className="arrow" />
      </button>

      <div className="lp-plan__inc">
        <b>{v.edition}</b>
        <span>{v.includes}…</span>
      </div>
      <ul className="lp-plan__list">
        {v.features.map((f) => (
          <li key={f}>
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3.5 8.4 6.5 11.2 12.5 4.8" />
            </svg>
            {f}
          </li>
        ))}
      </ul>
    </article>
  );
}

export default function Pricing() {
  const [period, setPeriod] = useState('monthly');
  return (
    <section className="lp-sec lp-pricing" id="versions" aria-labelledby="lp-pricing-title">
      <div className="lp-wrap">
        <Reveal as="header" className="lp-head lp-head--split">
          <h2 id="lp-pricing-title" className="lp-h2">
            Simple plans for
            <br />
            <span className="lp-mute">every kind of creator</span>
          </h2>
          <p className="lp-p">Start with FLARE EDIT free forever. Upgrade monthly, or pay yearly and save 33% — every edition includes everything before it.</p>
        </Reveal>

        <Reveal className="lp-billing" delay={60}>
          <div className="lp-billing__switch" role="tablist" aria-label="Billing period">
            {['monthly', 'yearly'].map((k) => (
              <button key={k} type="button" role="tab" aria-selected={period === k} className={period === k ? 'is-on' : ''} onClick={() => setPeriod(k)}>
                {k === 'monthly' ? 'Monthly' : 'Yearly'}
                {k === 'yearly' && <em>Save 33%</em>}
              </button>
            ))}
          </div>
          <span className="lp-billing__hint">{period === 'yearly' ? 'Yearly: 365 days of access, paid once.' : 'Monthly: 30 days of access, paid once.'} Prices in USD · no auto-renewal.</span>
        </Reveal>

        <div className="lp-plans">
          {VERSIONS.map((v, i) => (
            <Reveal key={v.id} className="lp-plans__cell" delay={i * 90}>
              <PlanCard v={v} level={i} period={period} />
            </Reveal>
          ))}
        </div>

        <Reveal as="p" className="lp-plans__note" delay={120}>
          <span className="lp-dot" /> Secure checkout by Razorpay · cards and UPI accepted · prices in USD · Plans activate instantly after payment · No auto-renewal.{' '}
          <LegalLink slug="billing">Billing Policy</LegalLink> · <LegalLink slug="refunds">Refund Policy</LegalLink>
        </Reveal>
      </div>
    </section>
  );
}
