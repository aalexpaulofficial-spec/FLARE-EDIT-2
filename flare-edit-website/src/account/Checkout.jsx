/**
 * Checkout — /account.html?view=checkout&plan=<plus|pro|ultra>&period=<m1|m10|m20|m48>&cur=<INR|USD>
 *
 * Left: "Your cart" — plan, subscription period, monthly price vs the regular price, savings, renewal
 * terms, the "biggest savings" banner and the plan's benefits. Right: the order summary — totals,
 * GST, coupon, savings and the amount to pay. Prices change instantly (src/data/pricing.js); the
 * server re-computes everything (api/_lib/prices.js) for the quote and the Razorpay order, so what is
 * charged never comes from the browser.
 */
import Celebrate from './Celebrate.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { checkoutPlan, quoteCheckout, getAccount, PLAN_NAME } from '../lib/account.js';
import { isDesktop } from '../lib/platform.js';
import { VERSIONS } from '../data/versions.js';
import { PERIODS, MONTHS, BEST_PERIOD, BONUS_DAYS, GST_RATE, AI_CREDITS, PAY_METHODS, perMonthIn, priceIn, regularIn, fmtIn, normPeriod, normCurrency, setPayCurrency } from '../data/pricing.js';
import { LegalLink } from '../legal/LegalLink.jsx';
import './checkout.css';

const PAID = ['plus', 'pro', 'ultra'];
const TIER = { free: 1, plus: 2, pro: 3, ultra: 4 };
const round2 = (n) => Math.round(n * 100) / 100;
const q = () => new URLSearchParams(location.search);
const fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const addDays = (from, days) => new Date(new Date(from).getTime() + days * 864e5);

/** Everything the summary shows, in major units — the same formulas as the server's quote(). */
function totals(plan, period, cur, pct) {
  const base = priceIn(plan, period, cur);
  const regular = regularIn(plan, period, cur);
  const couponOff = round2((base * pct) / 100);
  const total = round2(base - couponOff);
  const rate = GST_RATE[cur] || 0;
  const tax = rate ? round2(total - total / (1 + rate)) : 0;
  return { base, regular, periodOff: round2(regular - base), couponOff, total, tax, saved: round2(regular - total), pct: regular ? Math.round((1 - total / regular) * 100) : 0 };
}

const Tick = () => (
  <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.5 8.4 6.5 11.2 12.5 4.8" />
  </svg>
);
const Lock = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3.5" y="7" width="9" height="6.5" rx="1.6" />
    <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" />
  </svg>
);

export default function Checkout({ session, demo = false }) {
  const [plan, setPlanState] = useState(() => (PAID.includes(q().get('plan')) ? q().get('plan') : 'ultra'));
  const [period, setPeriodState] = useState(() => normPeriod(q().get('period') || BEST_PERIOD));
  const [cur, setCurState] = useState(() => normCurrency(q().get('cur') || localStorage.getItem('fe.payCurrency') || 'INR'));
  const [codeInput, setCodeInput] = useState('');
  const [coupon, setCoupon] = useState(null); // { code, percentOff }
  const [couponMsg, setCouponMsg] = useState(null); // { kind, text }
  const [checking, setChecking] = useState(false);
  const [server, setServer] = useState(null); // last server quote
  const [blocked, setBlocked] = useState(null);
  const [acc, setAcc] = useState(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const verified = !!session.user.email_confirmed_at;

  // Keep the URL in step, so a refresh or a shared link shows the same cart.
  useEffect(() => {
    const u = new URL(location.href);
    u.searchParams.set('plan', plan);
    u.searchParams.set('period', period);
    u.searchParams.set('cur', cur);
    history.replaceState(null, '', u);
  }, [plan, period, cur]);
  const setPlan = (p) => (setPlanState(p), setError(null));
  const setPeriod = (p) => (setPeriodState(p), setError(null));
  const setCur = (c) => (setCurState(c), setPayCurrency(c), setError(null));

  useEffect(() => {
    if (!demo) getAccount().then(setAcc).catch(() => {});
  }, []);

  // Server quote (confirms the price, checks the coupon and whether this purchase is allowed).
  const seq = useRef(0);
  useEffect(() => {
    if (demo) return undefined; // dev preview: local prices only
    const n = ++seq.current;
    const t = setTimeout(() => {
      quoteCheckout(plan, period, cur, coupon?.code || '')
        .then((r) => {
          if (n !== seq.current) return;
          setServer(r.quote);
          setBlocked(r.blocked || null);
          if (coupon && r.coupon && !r.coupon.ok) {
            setCoupon(null);
            setCouponMsg({ kind: 'error', text: r.coupon.error || 'That code doesn’t apply here.' });
          }
        })
        .catch(() => n === seq.current && setServer(null));
    }, 150);
    return () => clearTimeout(t);
  }, [plan, period, cur, coupon, demo]);

  const v = VERSIONS.find((x) => x.id === plan);
  const months = MONTHS[period];
  const t = useMemo(() => totals(plan, period, cur, coupon?.percentOff || 0), [plan, period, cur, coupon]);
  const best = totals(plan, BEST_PERIOD, cur, 0);
  const bonusDays = BONUS_DAYS[plan] || 0;
  const paidUntil = addDays(Date.now(), months * 30);
  const accessUntil = addDays(paidUntil, bonusDays);
  // The server's figure wins if it ever differs (it is what Razorpay will charge).
  const payable = server && server.plan === plan && server.period === period && server.currency === cur ? server.total / 100 : t.total;
  const lower = acc && TIER[acc.plan_id] > TIER[plan] && !acc.expired;

  const applyCode = async (e) => {
    e.preventDefault();
    const code = codeInput.trim();
    if (!code) return;
    setChecking(true);
    setCouponMsg(null);
    if (demo) {
      // dev preview: DEMO10 = 10% off
      setChecking(false);
      if (code.toUpperCase() === 'DEMO10') {
        setCoupon({ code, percentOff: 10 });
        setCouponMsg({ kind: 'ok', text: '10% off applied.' });
      } else setCouponMsg({ kind: 'error', text: 'That code isn’t valid.' });
      return;
    }
    try {
      const r = await quoteCheckout(plan, period, cur, code);
      if (r.coupon?.ok) {
        setCoupon({ code, percentOff: r.coupon.percentOff });
        setCouponMsg({ kind: 'ok', text: `${r.coupon.percentOff}% off applied.` });
      } else setCouponMsg({ kind: 'error', text: r.coupon?.error || 'That code isn’t valid.' });
    } catch (x) {
      setCouponMsg({ kind: 'error', text: x.message || 'Couldn’t check the code. Please try again.' });
    } finally {
      setChecking(false);
    }
  };

  const pay = async () => {
    setPaying(true);
    setError(null);
    if (demo) {
      // dev preview: no Razorpay — jump straight to the thank-you screen
      setPaying(false);
      setDone({ receipt: 'FE-2026-0142', expiresAt: accessUntil, amount: payable, renewal: false });
      return;
    }
    try {
      const r = await checkoutPlan(plan, period, cur, coupon?.code || '');
      setDone({ receipt: r.receipt, expiresAt: r.expiresAt, amount: payable, renewal: !!r.renewal });
    } catch (x) {
      if (!x.cancelled) setError({ kind: x.external ? 'ok' : 'error', text: x.message });
    } finally {
      setPaying(false);
    }
  };

  if (done) {
    const first = (acc?.full_name || '').trim().split(/\s+/)[0];
    const paidLine = `${done.amount === 0 ? 'Activated with a 100% discount code — nothing was charged —' : `Paid ${fmtIn(done.amount, cur)}`} for ${PLAN_NAME[plan]} · ${months} ${months === 1 ? 'month' : 'months'}${bonusDays ? ' + 1 year free' : ''}${done.receipt ? ` · Receipt ${done.receipt}` : ''}. ${done.amount === 0 ? 'A confirmation is on its way to your inbox' : 'Your receipt is on its way to your inbox'} — nothing renews automatically.`;
    return (
      <div className="co">
        <Header />
        <Celebrate plan={plan} name={first} until={done.expiresAt || accessUntil} kind={done.renewal ? 'renewal' : 'paid'} paid={paidLine} onClose={() => (location.href = '/account.html?view=dashboard')} />
      </div>
    );
  }

  const save = (p) => Math.round((1 - perMonthIn(plan, p, cur) / perMonthIn(plan, 'm1', cur)) * 100);
  const word = (n) => (n === 1 ? 'month' : 'months');

  return (
    <div className={`co co--${plan}`}>
      <Header step={2} />
      <main className="co-main">
        <div className="co-intro">
          <p className="co-eyebrow">Checkout</p>
          <h1 className="co-title">
            Build your <span>{PLAN_NAME[plan]}</span> plan
          </h1>
          <p className="co-lede">Pick a plan and how long you want it. One payment, no auto-renewal — {bonusDays ? 'plus 1 extra year free on top.' : 'every creative tool unlocked.'}</p>
        </div>

        <div className="co-grid">
          {/* ------------------------------------------------------------ left */}
          <section className="co-cart" aria-label="Your plan">
            {/* 1 — plan */}
            <div className="co-step">
              <div className="co-step__head">
                <span className="co-step__n">1</span>
                <h2>Choose your plan</h2>
                <div className="co-seg co-seg--cur" role="tablist" aria-label="Currency">
                  {['INR', 'USD'].map((c) => (
                    <button key={c} type="button" role="tab" aria-selected={cur === c} className={cur === c ? 'is-on' : ''} onClick={() => setCur(c)} title={PAY_METHODS[c]}>
                      {c === 'INR' ? '₹ INR' : '$ USD'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="co-plans" role="radiogroup" aria-label="Plan">
                {PAID.map((p) => {
                  const pv = VERSIONS.find((x) => x.id === p);
                  return (
                    <button key={p} type="button" role="radio" aria-checked={plan === p} className={`co-plan co-plan--${p} ${plan === p ? 'is-on' : ''}`} onClick={() => setPlan(p)}>
                      <span className="co-plan__bar" aria-hidden="true" />
                      <span className="co-plan__radio" aria-hidden="true">{plan === p && <Tick />}</span>
                      <b>{p.toUpperCase()}</b>
                      <small>{pv.edition}</small>
                      <span className="co-plan__from">
                        from <strong>{fmtIn(perMonthIn(p, BEST_PERIOD, cur), cur)}</strong>/mo
                      </span>
                      {BONUS_DAYS[p] ? <em className="co-plan__tag">+1 year free</em> : <em className="co-plan__tag co-plan__tag--ai">All AI tools</em>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2 — duration */}
            <div className="co-step">
              <div className="co-step__head">
                <span className="co-step__n">2</span>
                <h2>Choose how long</h2>
                <span className="co-step__hint">Longer plans cost less per month</span>
              </div>
              <div className="co-periods" role="radiogroup" aria-label="Duration">
                {PERIODS.map((p) => {
                  const off = save(p);
                  return (
                    <button key={p} type="button" role="radio" aria-checked={period === p} className={`co-period ${period === p ? 'is-on' : ''}`} onClick={() => setPeriod(p)}>
                      {p === BEST_PERIOD && <em className="co-period__best">Best value</em>}
                      <span className="co-period__len">
                        {MONTHS[p]} <small>{word(MONTHS[p])}</small>
                      </span>
                      <span className="co-period__pm">
                        {fmtIn(perMonthIn(plan, p, cur), cur)}
                        <small>/mo</small>
                      </span>
                      <span className="co-period__total">{fmtIn(priceIn(plan, p, cur), cur)} once</span>
                      <span className={`co-period__save ${off > 0 ? '' : 'is-none'}`}>{off > 0 ? `Save ${off}%` : 'Regular price'}</span>
                    </button>
                  );
                })}
              </div>
              {period !== BEST_PERIOD && (
                <button type="button" className="co-nudge" onClick={() => setPeriod(BEST_PERIOD)}>
                  <span>
                    <b>Tip:</b> 48 months is {fmtIn(perMonthIn(plan, BEST_PERIOD, cur), cur)}/month — save {save(BEST_PERIOD)}% on {v.suffix}.
                  </span>
                  <span className="co-nudge__go">Switch →</span>
                </button>
              )}
              <p className="co-terms">
                Nothing renews automatically and no card is saved. Before your plan ends we remind you; if you continue, you pay the price shown then for the period you pick.
              </p>
            </div>

            {/* 3 — included */}
            <div className="co-step co-step--soft">
              <div className="co-step__head">
                <span className="co-step__n">
                  <Tick />
                </span>
                <h2>Included in {PLAN_NAME[plan]}</h2>
              </div>
              <ul className="co-benefits">
                {v.features.map((f) => (
                  <li key={f}>
                    <Tick />
                    {f}
                  </li>
                ))}
              </ul>
              <p className="co-small">
                {v.includes}. AI generation credits ({AI_CREDITS[plan]} a month) run during the paid {months} {word(months)}
                {bonusDays ? '; the free extra year includes every editing tool and on-device AI tool' : ''}. Your footage always stays on your device.
              </p>
            </div>
          </section>

          {/* ----------------------------------------------------------- right */}
          <aside className="co-sum" aria-label="Order summary">
            <div className="co-ticket">
              <div className="co-ticket__top">
                <span className="co-ticket__label">Order summary</span>
                <h2>{PLAN_NAME[plan]}</h2>
                <p>
                  {months} {word(months)}
                  {bonusDays ? ' + 1 year free' : ''} · {cur === 'INR' ? 'Indian rupees' : 'US dollars'}
                </p>
              </div>

              <dl className="co-lines">
                <div>
                  <dt>
                    Regular price
                    <small>
                      {months} × {fmtIn(perMonthIn(plan, 'm1', cur), cur)}
                    </small>
                  </dt>
                  <dd>{fmtIn(t.regular, cur)}</dd>
                </div>
                {t.periodOff > 0 && (
                  <div className="is-off">
                    <dt>{months}-month discount</dt>
                    <dd>−{fmtIn(t.periodOff, cur)}</dd>
                  </div>
                )}
                {coupon && (
                  <div className="is-off">
                    <dt>
                      Code {coupon.code.toUpperCase()} <small>{coupon.percentOff}% off</small>
                    </dt>
                    <dd>−{fmtIn(t.couponOff, cur)}</dd>
                  </div>
                )}
                {bonusDays > 0 && (
                  <div className="is-off">
                    <dt>
                      +1 year free <small>365 days added on top</small>
                    </dt>
                    <dd>{cur === 'INR' ? '₹0' : '$0'}</dd>
                  </div>
                )}
                <div className="co-lines__tax">
                  <dt>{cur === 'INR' ? 'GST 18% (included)' : 'Taxes'}</dt>
                  <dd>{cur === 'INR' ? fmtIn(t.tax, cur) : 'None'}</dd>
                </div>
              </dl>

              <div className="co-ticket__cut" aria-hidden="true" />

              <div className="co-total">
                <span>Total to pay</span>
                <strong>{fmtIn(payable, cur)}</strong>
              </div>
              {t.saved > 0 && (
                <p className="co-saved">
                  You save <b>{fmtIn(t.saved, cur)}</b> ({t.pct}%){bonusDays ? ' + 1 year free' : ''}
                </p>
              )}

              <form className="co-coupon" onSubmit={applyCode}>
                <label htmlFor="co-code">Discount code</label>
                <div>
                  <input id="co-code" value={codeInput} onChange={(e) => setCodeInput(e.target.value)} placeholder="Enter code" autoComplete="off" spellCheck={false} />
                  {coupon ? (
                    <button type="button" className="co-btn co-btn--ghost co-btn--sm" onClick={() => (setCoupon(null), setCouponMsg(null), setCodeInput(''))}>
                      Remove
                    </button>
                  ) : (
                    <button className="co-btn co-btn--ghost co-btn--sm" disabled={checking || !codeInput.trim()}>
                      {checking ? 'Checking…' : 'Apply'}
                    </button>
                  )}
                </div>
                {couponMsg ? <p className={`co-msg co-msg--${couponMsg.kind}`}>{couponMsg.text}</p> : <p className="co-coupon__hint">Access codes that unlock a plan are redeemed on your Dashboard, not here.</p>}
              </form>

              {!verified && <p className="co-msg co-msg--error">Please verify your email address first — check your inbox (and the spam folder).</p>}
              {blocked && <p className="co-msg co-msg--error">{blocked}</p>}
              {!blocked && lower && <p className="co-msg co-msg--error">You already have a higher plan — it includes everything in {PLAN_NAME[plan]}.</p>}
              {error && <p className={`co-msg co-msg--${error.kind}`}>{error.text}</p>}

              <button type="button" className="co-btn co-btn--grad co-btn--block" disabled={paying || !verified || !!blocked || lower} onClick={pay}>
                <Lock />
                {payable === 0 ? (paying ? 'Activating…' : isDesktop() ? 'Activate free in your browser' : `Activate ${PLAN_NAME[plan]} free`) : paying ? 'Opening secure payment…' : isDesktop() ? `Pay ${fmtIn(payable, cur)} in your browser` : `Pay ${fmtIn(payable, cur)}`}
              </button>

              <ul className="co-facts">
                <li>
                  <Tick /> Access until <b>{fmtDate(accessUntil)}</b>
                </li>
                <li>
                  <Tick /> One payment — never auto-renewed
                </li>
                <li>
                  <Tick /> Secured by Razorpay · {PAY_METHODS[cur]}
                </li>
              </ul>
              <p className="co-legal">
                <LegalLink slug="billing">Billing Policy</LegalLink> · <LegalLink slug="refunds">Refund Policy</LegalLink> · <LegalLink slug="terms">Terms</LegalLink>
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

function Header({ step = 0 }) {
  const steps = ['Plan', 'Duration', 'Payment'];
  return (
    <header className="co-head">
      <a className="co-brand" href="/">
        <img src="/brand/flare-edit-icon-180.png" alt="" width="28" height="28" />
        <span>FLARE EDIT</span>
      </a>
      {step > 0 && (
        <ol className="co-steps" aria-label="Checkout steps">
          {steps.map((x, i) => (
            <li key={x} className={i < step ? 'is-done' : i === step ? 'is-on' : ''}>
              <span>{i + 1}</span>
              {x}
            </li>
          ))}
        </ol>
      )}
      <span className="co-secure">
        <Lock /> Secure checkout
      </span>
      <a className="co-back" href="/account.html?view=dashboard">
        Dashboard
      </a>
    </header>
  );
}
