import { useState } from 'react';
import Reveal from '../Reveal.jsx';
import { LegalLink } from '../../legal/LegalLink.jsx';
import Icon from '../Icon.jsx';
import { useToast } from '../Toast.jsx';
import { VERSIONS, versionName } from '../../data/versions.js';
import { priceIn, perMonthIn, dealIn, fmtIn, payCurrency, setPayCurrency, PAY_METHODS, BEST_PERIOD, MONTHS, BONUS_DAYS, checkoutUrl } from '../../data/pricing.js';

/**
 * Previous (dark) landing "Plans" section — kept for App.jsx's NEW_LANDING switch.
 * Same pricing as the current landing: the lowest monthly price (48 months) with the regular
 * 1-month price struck through; paid plans open the checkout. Free → /editor.html.
 */
function PlanCard({ v, level, cur }) {
  const toast = useToast();
  const paid = v.id !== 'free';
  const deal = paid ? dealIn(v.id, BEST_PERIOD, cur) : null;
  const bonus = paid && BONUS_DAYS[v.id] > 0;
  const start = () => {
    toast(`Opening ${versionName(v)}…`, paid ? 'Choose 1, 10, 20 or 48 months at checkout.' : 'Free forever — sign in to start creating.');
    window.location.href = paid ? checkoutUrl(v.id, BEST_PERIOD, cur) : '/editor.html';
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
        {bonus && <span className="lp-plan__badge lp-plan__badge--promo">+1 year free</span>}
      </div>

      <h3 className="lp-plan__name" id={`plan-${v.id}`}>
        {v.base}
        {v.suffix && <span> {v.suffix}</span>}
      </h3>
      <p className="lp-plan__desc">{v.desc}</p>

      <div className="lp-plan__pricing">
        <p className="lp-plan__was">
          {deal ? (
            <>
              <s>{fmtIn(perMonthIn(v.id, 'm1', cur), cur)}</s> a month on the 1-month plan · save {deal.pct}%
            </>
          ) : (
            ' '
          )}
        </p>
        <div className="lp-plan__price">
          <span className="lp-plan__amount">{paid ? fmtIn(perMonthIn(v.id, BEST_PERIOD, cur), cur) : cur === 'INR' ? '₹0' : '$0'}</span>
          <span className="lp-plan__per">/ {paid ? 'month' : 'forever'}</span>
        </div>
        <p className="lp-plan__bill">
          {paid ? `${fmtIn(priceIn(v.id, BEST_PERIOD, cur), cur)} billed once for ${MONTHS[BEST_PERIOD]} months${cur === 'INR' ? ' (incl. GST)' : ''}` : 'Free forever · no card needed'}
        </p>
        <p className="lp-plan__deal lp-plan__deal--quiet">{paid ? `1, 10 and 20-month plans too${bonus ? ' · +1 year free' : ''}` : 'Upgrade any time — your projects come with you'}</p>
      </div>

      <button className={`lp-btn ${v.featured ? 'lp-btn--accent' : 'lp-btn--dark'} lp-plan__btn`} onClick={start}>
        {paid ? `Get ${v.suffix}` : 'Start free'}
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
        {v.locked?.map((f) => (
          <li key={f} className="is-locked">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3.5" y="7" width="9" height="6.5" rx="1.6" />
              <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" />
            </svg>
            <span>
              {f} <small>· higher plan</small>
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}

export default function Pricing() {
  const [cur, setCur] = useState(payCurrency);
  const pickCur = (c) => (setCur(c), setPayCurrency(c));
  return (
    <section className="lp-sec lp-pricing" id="versions" aria-labelledby="lp-pricing-title">
      <div className="lp-wrap">
        <Reveal as="header" className="lp-head lp-head--split">
          <h2 id="lp-pricing-title" className="lp-h2">
            Simple plans for
            <br />
            <span className="lp-mute">every kind of creator</span>
          </h2>
          <p className="lp-p">Start with FLARE EDIT free forever. Paid plans run for 1, 10, 20 or 48 months, paid once — the longer you choose, the less you pay each month.</p>
        </Reveal>

        <Reveal className="lp-billing" delay={60}>
          <div className="lp-billing__switch lp-billing__cur" role="tablist" aria-label="Payment currency">
            {[
              ['INR', 'Pay in INR ₹'],
              ['USD', 'Pay in USD $'],
            ].map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={cur === k} className={cur === k ? 'is-on' : ''} onClick={() => pickCur(k)}>
                {l}
              </button>
            ))}
          </div>
          <span className="lp-billing__hint">Monthly prices shown are for the 48-month plan, paid once upfront · charged in {cur} via {PAY_METHODS[cur]} · no auto-renewal.</span>
        </Reveal>

        <div className="lp-plans">
          {VERSIONS.map((v, i) => (
            <Reveal key={v.id} className="lp-plans__cell" delay={i * 90}>
              <PlanCard v={v} level={i} cur={cur} />
            </Reveal>
          ))}
        </div>

        <Reveal as="p" className="lp-plans__note" delay={120}>
          <span className="lp-dot" /> Secure checkout by Razorpay · savings are measured against the 1-month price · Plans activate instantly after payment · No auto-renewal.{' '}
          <LegalLink slug="billing">Billing Policy</LegalLink> · <LegalLink slug="refunds">Refund Policy</LegalLink>
        </Reveal>
      </div>
    </section>
  );
}
