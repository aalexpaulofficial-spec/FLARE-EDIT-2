import { useState } from 'react';
import Reveal from '../Reveal.jsx';
import { LegalLink } from '../../legal/LegalLink.jsx';
import Icon from '../Icon.jsx';
import { useToast } from '../Toast.jsx';
import { VERSIONS, priceLabel, versionName } from '../../data/versions.js';
import { usePromotion, promoDate } from '../../lib/promo.js';
import { priceIn, fmtIn, yearlyDeal, yearlyPerMonth, payCurrency, setPayCurrency, PAY_METHODS } from '../../data/pricing.js';

const OTHER = { USD: 'INR', INR: 'USD' };
const CUR_WORDS = { USD: 'US dollars', INR: 'Indian rupees' };
/** Headline price in a currency: the monthly price, or the yearly price spread over 12 months. */
const perMonthIn = (id, yearly, cur) =>
  !yearly ? priceIn(id, 'monthly', cur) : cur === 'INR' ? Math.floor(priceIn(id, 'yearly', 'INR') / 12) : yearlyPerMonth(id);

/**
 * Landing "Plans" section — reference design language. Plan data, prices and the
 * checkout routing are exactly the ones used before (src/data/versions.js, pricing.js):
 *   Free → /editor.html (sign-in enforced there), paid → /account.html?view=signup&buy=<id>.
 */
function PlanCard({ v, level, period, cur, promo }) {
  const price = priceLabel(v, period);
  const toast = useToast();
  const yearly = period === 'yearly';
  const alt = OTHER[cur];
  const deal = yearly ? yearlyDeal(v.id, cur) : null;
  const charge = fmtIn(priceIn(v.id, period, cur), cur);
  const promoTiers = { lionz: 1, plus: 2, pro: 3, ultra: 4 };
  const free = promo && promoTiers[v.id] > 1 && promoTiers[v.id] <= promoTiers[promo.plan_id]; // free right now through the promotion
  const start = () => {
    if (free) {
      toast(`Opening ${versionName(v)}…`, `Free for everyone until ${promoDate(promo.ends_at)} — sign in to start creating.`);
      window.location.href = '/editor.html?v=plus';
      return;
    }
    toast(`Opening ${versionName(v)}…`, price.free ? 'Free forever — sign in to start creating.' : `${v.edition} · ${charge} ${yearly ? 'a year' : 'a month'} in ${cur} — secure checkout by Razorpay.`);
    window.location.href = price.free ? '/editor.html' : `/account.html?view=signup&buy=${v.id}&period=${period}&cur=${cur}`;
  };

  return (
    <article className={`lp-plan ${v.featured ? 'is-featured' : ''} ${free ? 'is-promo' : ''}`} aria-labelledby={`plan-${v.id}`}>
      <div className="lp-plan__top">
        <span className="lp-plan__meter" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={i <= level ? 'is-on' : ''} />
          ))}
        </span>
        {v.featured && <span className="lp-plan__badge">Best value</span>}
        {free && <span className="lp-plan__badge lp-plan__badge--promo">Free for 1 year</span>}
      </div>

      <h3 className="lp-plan__name" id={`plan-${v.id}`}>
        {v.base}
        {v.suffix && <span> {v.suffix}</span>}
      </h3>
      <p className="lp-plan__desc">{v.desc}</p>

      {free ? (
        <div className="lp-plan__pricing">
          <p className="lp-plan__was">
            <s>{fmtIn(priceIn(v.id, period, cur), cur)}</s> {yearly ? 'a year' : 'a month'} — free for now
          </p>
          <div className="lp-plan__price">
            <span className="lp-plan__amount">{cur === 'INR' ? '₹0' : '$0'}</span>
            <span className="lp-plan__per">until {promoDate(promo.ends_at)}</span>
          </div>
          <p className="lp-plan__bill">Every account gets {v.suffix} free for a full year — no card needed.</p>
          <p className="lp-plan__inr">Then {fmtIn(priceIn(v.id, 'monthly', cur), cur)} a month or {fmtIn(priceIn(v.id, 'yearly', cur), cur)} a year, only if you choose.</p>
          <p className="lp-plan__deal lp-plan__deal--promo">
            <b>V2 — free for 1 year.</b> We’ll remind you before it ends. Nothing is ever charged automatically.
          </p>
        </div>
      ) : (
        <div className="lp-plan__pricing">
          <p className="lp-plan__was">
            {deal ? (
              <>
                <s>{fmtIn(priceIn(v.id, 'monthly', cur), cur)}</s> a month on the monthly plan
              </>
            ) : (
              ' '
            )}
          </p>
          <div className="lp-plan__price">
            <span className="lp-plan__amount">{price.free ? (cur === 'INR' ? '₹0' : '$0') : fmtIn(perMonthIn(v.id, yearly, cur), cur)}</span>
            <span className="lp-plan__per">/ {price.per}</span>
          </div>
          <p className="lp-plan__bill">
            {price.free ? 'Free forever · no card needed' : yearly ? `${fmtIn(priceIn(v.id, 'yearly', cur), cur)} billed yearly · 365 days` : 'Billed monthly · 30 days'}
          </p>
          <p className="lp-plan__inr">
            {price.free ? (
              'No time limit'
            ) : (
              <>
                or <b>{fmtIn(priceIn(v.id, period, alt), alt)}</b> {yearly ? 'a year' : 'a month'} in {CUR_WORDS[alt]}
              </>
            )}
          </p>
          {!price.free && yearly && deal && (
            <p className="lp-plan__deal">
              <b>Save {fmtIn(deal.saved, cur)}</b> ({deal.pct}%) vs 12 months on the monthly plan
            </p>
          )}
          {price.free && <p className="lp-plan__deal lp-plan__deal--quiet">Upgrade any time — your projects come with you</p>}
          {!price.free && !yearly && <p className="lp-plan__deal lp-plan__deal--quiet">Pay yearly and save {yearlyDeal(v.id, cur)?.pct}%</p>}
        </div>
      )}

      <button className={`lp-btn ${v.featured ? 'lp-btn--accent' : 'lp-btn--dark'} lp-plan__btn`} onClick={start}>
        {free ? `Get ${v.suffix} free` : price.free ? 'Start free' : `Get ${v.suffix}`}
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
  const promo = usePromotion();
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
            {period === 'yearly' ? 'Yearly: 365 days of access, paid once.' : 'Monthly: 30 days of access, paid once.'} Prices in {cur === 'INR' ? 'rupees' : 'US dollars'} · charged in {cur} via {PAY_METHODS[cur]} · no auto-renewal.
          </span>
        </Reveal>

        <div className="lp-plans">
          {VERSIONS.map((v, i) => (
            <Reveal key={v.id} className="lp-plans__cell" delay={i * 90}>
              <PlanCard v={v} level={i} period={period} cur={cur} promo={promo} />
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
