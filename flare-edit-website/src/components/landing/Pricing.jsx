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
function PlanCard({ v, level }) {
  const price = priceLabel(v);
  const toast = useToast();
  const start = () => {
    toast(`Opening ${versionName(v)}…`, price.free ? 'Free forever — sign in to start creating.' : `${v.edition} · ${price.amount} for ${price.per} — secure checkout by Razorpay.`);
    window.location.href = price.free ? '/editor.html' : `/account.html?view=signup&buy=${v.id}`;
  };

  return (
    <article className={`lp-plan ${v.featured ? 'is-featured' : ''}`} aria-labelledby={`plan-${v.id}`}>
      <div className="lp-plan__top">
        <span className="lp-plan__meter" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={i <= level ? 'is-on' : ''} />
          ))}
        </span>
        {v.featured && <span className="lp-plan__badge">Best value</span>}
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
          <small>{price.free ? 'No card needed' : 'UPI · cards · Razorpay'}</small>
        </span>
      </div>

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
  return (
    <section className="lp-sec lp-pricing" id="versions" aria-labelledby="lp-pricing-title">
      <div className="lp-wrap">
        <Reveal as="header" className="lp-head lp-head--split">
          <h2 id="lp-pricing-title" className="lp-h2">
            Simple plans for
            <br />
            <span className="lp-mute">every kind of creator</span>
          </h2>
          <p className="lp-p">Start with FLARE EDIT free forever. Unlock PLUS ₹249, PRO ₹499 and ULTRA ₹999 a month — 30 days of access, and every edition includes everything before it.</p>
        </Reveal>

        <div className="lp-plans">
          {VERSIONS.map((v, i) => (
            <Reveal key={v.id} className="lp-plans__cell" delay={i * 90}>
              <PlanCard v={v} level={i} />
            </Reveal>
          ))}
        </div>

        <Reveal as="p" className="lp-plans__note" delay={120}>
          <span className="lp-dot" /> Secure checkout by Razorpay · UPI and cards accepted · Plans activate instantly after payment · No auto-renewal.{' '}
          <LegalLink slug="billing">Billing Policy</LegalLink> · <LegalLink slug="refunds">Refund Policy</LegalLink>
        </Reveal>
      </div>
    </section>
  );
}
