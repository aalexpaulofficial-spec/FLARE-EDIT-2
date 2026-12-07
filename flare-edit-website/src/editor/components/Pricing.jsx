import { useState } from 'react';
import { LegalLink } from '../../legal/LegalLink.jsx';
import { useUI } from '../store.js';
import { setVersion } from '../actions.js';
import { EDITIONS } from '../features.js';
import { PLANS, planById, planByTier, fmtUSD, planName, redeemCoupon, checkout, PLAN_PRICES, PERIOD_DAYS, yearlySaving } from '../billing.js';
import { priceIn, fmtIn, yearlyDeal, payCurrency, setPayCurrency, PAY_METHODS } from '../../data/pricing.js';
import { VERSIONS } from '../../data/versions.js';
import { getAccess } from '../../lib/access.js';
import { promoDate } from '../../lib/promo.js';

const DESC = Object.fromEntries(VERSIONS.map((v) => [v.id, v.desc]));
const VER = Object.fromEntries(VERSIONS.map((v) => [v.id, v]));

const TAGLINE = Object.fromEntries(EDITIONS.map((e) => [e.id, e.tagline]));
const V = Object.fromEntries(EDITIONS.map((e) => [e.id, e.v]));

const Lock = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
  </svg>
);

const Check = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.5 8.4 6.6 11.4 12.5 5" />
  </svg>
);

/**
 * Plan picker + checkout: Free + PLUS / PRO / ULTRA (30-day plans), access code, and Razorpay payment.
 * Owned plans show “Owned” (and switch the editor to them); higher plans can be bought, the current paid plan renewed.
 */
export function PricingPanel({ initial, title, sub }) {
  const owned = useUI((u) => u.owned) || 0;
  const version = useUI((u) => u.version);
  const firstOpen = PLANS.find((p) => p.tier > owned)?.id || 'ultra';
  const [sel, setSel] = useState(planById(initial)?.tier >= owned && planById(initial)?.usd ? initial : firstOpen);
  const [period, setPeriod] = useState('monthly');
  const [cur, setCurState] = useState(payCurrency);
  const setCur = (c) => (setCurState(c), setPayCurrency(c));
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(null); // 'coupon' | 'pay'
  const [msg, setMsg] = useState(null); // { kind, text }
  const plan = planById(sel);
  const renew = plan && plan.usd > 0 && plan.tier === owned;
  const canBuy = plan && plan.usd > 0 && plan.tier >= owned;
  const priceAt = (p) => priceIn(p.id, period, cur);
  const days = PERIOD_DAYS[period];
  // A running promotion (e.g. V2 – PLUS free for 1 year) that gives this account its plan.
  const promo = getAccess().account?.promo || null;
  const promoFree = (p) => !!promo && p.usd > 0 && p.tier <= owned;

  const run = async (what, fn) => {
    setBusy(what);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg({ kind: 'error', text: e.message || 'Something went wrong.' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="prc">
      <header className="prc__head">
        <span className="prc__badge">FLARE EDIT by FLAMESONE</span>
        <h2>{title || 'Choose your FLARE EDIT plan'}</h2>
        <p>{sub || 'FLARE EDIT is free. PLUS is $7.99, PRO $14.99 and ULTRA $29.99 a month — or pay yearly and save 33%. Higher plans include everything below them.'}</p>
        {promo && <p className="prc__promo">V2 – Free for 1 Year: {planName(planByTier(owned) || PLANS[1])} is free on your account until {promoDate(promo.ends_at)}. Nothing is charged automatically.</p>}
        <div className="prc-period" role="tablist" aria-label="Billing period">
          {['monthly', 'yearly'].map((k) => (
            <button key={k} type="button" role="tab" aria-selected={period === k} className={period === k ? 'is-on' : ''} onClick={() => setPeriod(k)}>
              {k === 'monthly' ? 'Monthly' : 'Yearly'}
              {k === 'yearly' && <em>Save {yearlySaving('ultra')}%</em>}
            </button>
          ))}
        </div>
        <div className="prc-period" role="tablist" aria-label="Payment currency">
          {['USD', 'INR'].map((k) => (
            <button key={k} type="button" role="tab" aria-selected={cur === k} className={cur === k ? 'is-on' : ''} onClick={() => setCur(k)} title={PAY_METHODS[k]}>
              {k === 'USD' ? 'USD $' : 'INR ₹'}
            </button>
          ))}
        </div>
      </header>

      <div className="prc__grid" role="radiogroup" aria-label="Plans">
        {PLANS.map((p) => {
          const own = p.tier <= owned;
          const on = sel === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={on}
              className={`prc-card prc-card--${p.id} ${on ? "is-sel" : ""} ${own ? "is-owned" : ""} ${p.id === "ultra" ? "is-top" : ""}`}
              onClick={() => {
                setSel(p.id);
                setMsg(null);
              }}
            >
              <span className="prc-card__top">
                <span className="prc-card__v">{V[p.id]}</span>
                {own ? (
                  <span className={`prc-card__state ${version === p.id ? 'is-current' : 'is-own'}`}>{promoFree(p) ? 'Free for 1 year' : version === p.id ? 'Current plan' : 'Owned'}</span>
                ) : (
                  <span className="prc-card__state is-up">{p.id === 'ultra' ? 'Best value' : 'Upgrade'}</span>
                )}
              </span>
              <b className="prc-card__name">{planName(p)}</b>
              <span className="prc-card__tag">{DESC[p.id] || TAGLINE[p.id]}</span>
              <span className="prc-card__price">
                {promoFree(p) ? (
                  <>
                    <s className="prc-card__was">{fmtIn(priceAt(p), cur)}</s>
                    <strong>{cur === 'INR' ? '₹0' : '$0'}</strong>
                    <em>until {promoDate(promo.ends_at)}</em>
                  </>
                ) : (
                  <>
                    {p.usd > 0 && period === 'yearly' && <s className="prc-card__was">{fmtIn(yearlyDeal(p.id, cur).was, cur)}</s>}
                    <strong>{p.usd ? fmtIn(priceAt(p), cur) : fmtUSD(0)}</strong>
                    <em>{p.usd ? (period === 'yearly' ? '/ year · 365 days' : '/ month · 30 days') : 'Forever'}</em>
                  </>
                )}
              </span>
              <span className="prc-card__inc">{VER[p.id]?.includes || ''}</span>
              <ul>
                {(VER[p.id]?.features || p.perks).map((x) => (
                  <li key={x}>
                    <Check />
                    {x}
                  </li>
                ))}
                {(VER[p.id]?.locked || []).map((x) => (
                  <li key={x} className="is-locked">
                    <Lock />
                    {x}
                    <small> · higher plan</small>
                  </li>
                ))}
              </ul>
              <span className={`prc-card__cta ${own ? 'is-own' : ''}`}>{own ? (version === p.id ? 'In use' : 'Switch to this plan') : on ? 'Selected' : 'Select'}</span>
            </button>
          );
        })}
      </div>

      <footer className="prc__foot">
        {canBuy ? (
          <>
            <form
              className="prc-coupon"
              onSubmit={(e) => {
                e.preventDefault();
                run('coupon', () => redeemCoupon(code));
              }}
            >
              <label htmlFor="prc-code">Coupon code</label>
              <div>
                <input id="prc-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter code" autoComplete="off" spellCheck={false} />
                <button type="submit" disabled={busy === 'coupon' || !code.trim()}>
                  {busy === 'coupon' ? 'Checking…' : 'Apply'}
                </button>
              </div>
            </form>
            <div className="prc-pay">
              <button type="button" className="prc-pay__btn" disabled={!!busy} onClick={() => run('pay', () => checkout(sel, period, cur))}>
                {busy === 'pay' ? 'Opening checkout…' : `${renew ? 'Renew' : 'Pay'} ${fmtIn(priceAt(plan), cur)} · ${days} days`}
              </button>
              <span className="prc-pay__note">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
                  <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
                </svg>
                Secure checkout by Razorpay · {cur === 'INR' ? 'charged in INR' : 'charged in USD'} · {PAY_METHODS[cur]}
              </span>
              <span className="prc-pay__legal">
                One-time payment for {days} days — no auto-renewal. By paying you agree to the <LegalLink slug="terms">Terms</LegalLink>,{' '}
                <LegalLink slug="billing">Billing Policy</LegalLink> and <LegalLink slug="refunds">Refund Policy</LegalLink>.
              </span>
            </div>
          </>
        ) : (
          <div className="prc-owned">
            <span>
              <Check /> {promoFree(plan) ? `${planName(plan)} is free on your account until ${promoDate(promo.ends_at)}.` : plan.usd ? `You own ${planName(plan)}.` : `${planName(plan)} is free and included with your account.`}
            </span>
            {version !== plan.id && (
              <button type="button" className="prc-pay__btn" onClick={() => setVersion(plan.id)}>
                Use {planName(plan)}
              </button>
            )}
          </div>
        )}
        {msg && <p className={`prc-msg prc-msg--${msg.kind}`}>{msg.text}</p>}
      </footer>
    </div>
  );
}

/** Full-screen lock — only shown if the account has no plan at all (every account gets Free at sign-up). */
export function PlanGate() {
  const owned = useUI((u) => u.owned) || 0;
  if (owned > 0) return null;
  return (
    <div className="prc-gate" role="dialog" aria-modal="true" aria-label="Choose your FLARE EDIT plan">
      <div className="prc-gate__card">
        <PricingPanel initial="ultra" sub="Pick a plan to start editing. FLARE EDIT is free; PLUS is $7.99, PRO $14.99 and ULTRA $29.99 a month (save 33% yearly). Every AI tool is included with V4 — ULTRA." />
      </div>
    </div>
  );
}
