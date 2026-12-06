import { useState } from 'react';
import Reveal from '../Reveal.jsx';
import { LegalLink } from '../../legal/LegalLink.jsx';
import Icon from '../Icon.jsx';
import { useToast } from '../Toast.jsx';
import { VERSIONS, priceLabel, versionName } from '../../data/versions.js';
import { priceIn, fmtIn, yearlyDeal, payCurrency, setPayCurrency, PAY_METHODS } from '../../data/pricing.js';

/**
 * Landing "Plans" section — reference design language. Plan data, prices and the
 * checkout routing are exactly the ones used before (src/data/versions.js, pricing.js):
 *   Free → /editor.html (sign-in enforced there), paid → /account.html?view=signup&buy=<id>.
 */
function PlanCard({ v, level, period, cur }) {
  const price = priceLabel(v, period);
  const toast = useToast();
  const yearly = period === 'yearly';
  const inr = priceIn(v.id, period, 'INR');
  const deal = yearly ? yearlyDeal(v.id, 'USD') : null;
  const dealInr = yearly ? yearlyDeal(v.id, 'INR') : null;
  const charge = fmtIn(priceIn(v.id, period, cur), cur);
  const start = () => {
    toast(`Opening ${versionName(v)}…`, price.free ? 'Free forever — sign in to start creating.' : `${v.edition} · ${charge} ${yearly ? 'a year' : 'a month'} in ${cur} — secure checkout by Razorpay.`);
    window.location.href = price.free ? '/editor.html' : `/account.html?view=signup&buy=${v.id}&period=${period}&cur=${cur}`;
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
        {deal && (
          <s className="lp-plan__was" title="Monthly price — what the same 12 months cost on the monthly plan">
            {fmtIn(priceIn(v.id, 'monthly', 'USD'), 'USD')}
          </s>
        )}
        <span className="lp-plan__amount">{price.amount}</span>
        <span className="lp-plan__per">
          / {price.per}
          <small>{price.free ? 'No card needed' : 'Cards · UPI'}</small>
        </span>
      </div>
      <p className="lp-plan__bill">{price.free ? 'Free forever — no time limit' : price.note}</p>
      {!price.free && (
        <p className="lp-plan__inr">
          or <b>{fmtIn(inr, 'INR')}</b> {yearly ? 'a year' : 'a month'} in Indian rupees
        </p>
      )}
      {deal && (
        <p className="lp-plan__deal">
          <s>{fmtIn(deal.was, 'USD')}</s> {fmtIn(deal.now, 'USD')} a year · you save {fmtIn(deal.saved, 'USD')} ({deal.pct}%)
          <small>
            vs 12 months on the monthly plan · in rupees you save {fmtIn(dealInr.saved, 'INR')}
          </small>
        </p>
      )}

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
          <p className="lp-p">A full creative editor for a fraction of what the big desktop suites cost. Start with FLARE EDIT free forever, upgrade monthly, or pay yearly and save 33% — every edition includes everything before it.</p>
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
          <div className="lp-billing__switch lp-billing__cur" role="tablist" aria-label="Payment currency">
            {[
              ['USD', 'Pay in USD $'],
              ['INR', 'Pay in INR ₹'],
            ].map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={cur === k} className={cur === k ? 'is-on' : ''} onClick={() => pickCur(k)}>
                {l}
              </button>
            ))}
          </div>
          <span className="lp-billing__hint">
            {period === 'yearly' ? 'Yearly: 365 days of access, paid once.' : 'Monthly: 30 days of access, paid once.'} Prices in USD with the rupee price below · {cur === 'INR' ? 'charged in INR' : 'charged in USD'} via {PAY_METHODS[cur]} · no auto-renewal.
          </span>
        </Reveal>

        <div className="lp-plans">
          {VERSIONS.map((v, i) => (
            <Reveal key={v.id} className="lp-plans__cell" delay={i * 90}>
              <PlanCard v={v} level={i} period={period} cur={cur} />
            </Reveal>
          ))}
        </div>

        <Reveal as="p" className="lp-plans__note" delay={120}>
          <span className="lp-dot" /> Secure checkout by Razorpay · pay in USD with international cards, or in INR with UPI, cards, net banking and wallets · the yearly saving is measured against 12 months of the monthly plan · Plans activate instantly after payment · No auto-renewal.{' '}
          <LegalLink slug="billing">Billing Policy</LegalLink> · <LegalLink slug="refunds">Refund Policy</LegalLink>
        </Reveal>
      </div>
    </section>
  );
}
