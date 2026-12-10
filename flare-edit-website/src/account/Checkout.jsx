/**
 * Checkout — /account.html?view=checkout&plan=<plus|pro|ultra>&period=<m1|m10|m20|m48>&cur=<INR|USD>
 *
 * Left: "Your cart" — plan, subscription period, monthly price vs the regular price, savings, renewal
 * terms, the "biggest savings" banner and the plan's benefits. Right: the order summary — totals,
 * GST, coupon, savings and the amount to pay. Prices change instantly (src/data/pricing.js); the
 * server re-computes everything (api/_lib/prices.js) for the quote and the Razorpay order, so what is
 * charged never comes from the browser.
 */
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
      setPaying(false);
      setError({ kind: 'ok', text: `Demo: Razorpay would open for ${fmtIn(payable, cur)} (${PLAN_NAME[plan]}, ${months} months).` });
      return;
    }
    try {
      const r = await checkoutPlan(plan, period, cur, coupon?.code || '');
      setDone({ receipt: r.receipt, expiresAt: r.expiresAt });
    } catch (x) {
      if (!x.cancelled) setError({ kind: x.external ? 'ok' : 'error', text: x.message });
    } finally {
      setPaying(false);
    }
  };

  if (done)
    return (
      <div className="co">
        <Header />
        <main className="co-done">
          <span className="co-done__tick">
            <Tick />
          </span>
          <h1>{PLAN_NAME[plan]} is active</h1>
          <p>
            Thank you! Your payment was verified{done.receipt ? <> — receipt <b>{done.receipt}</b></> : null}. A receipt is on its way to your inbox.
            {done.expiresAt ? <> Your plan is valid until <b>{fmtDate(done.expiresAt)}</b>.</> : null} It is already unlocked on the website and in the FLARE EDIT app for Windows.
          </p>
          <div className="co-done__actions">
            <a className="co-btn co-btn--grad" href={`/editor.html?v=${plan}`}>
              Enter Studio
            </a>
            <a className="co-btn co-btn--ghost" href="/account.html?view=dashboard">
              Go to dashboard
            </a>
          </div>
        </main>
      </div>
    );

  return (
    <div className="co">
      <Header />
      <main className="co-main">
        <h1 className="co-title">Your cart</h1>
        <div className="co-grid">
          {/* ------------------------------------------------------------ left */}
          <section className="co-cart" aria-label="Your cart">
            <div className="co-card">
              <div className="co-card__head">
                <div>
                  <h2>{PLAN_NAME[plan]}</h2>
                  <p>{v.edition}</p>
                </div>
                <div className="co-seg" role="tablist" aria-label="Plan">
                  {PAID.map((p) => (
                    <button key={p} type="button" role="tab" aria-selected={plan === p} className={plan === p ? 'is-on' : ''} onClick={() => setPlan(p)}>
                      {p.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="co-row">
                <label className="co-field">
                  <span>Subscription period</span>
                  <select value={period} onChange={(e) => setPeriod(e.target.value)}>
                    {PERIODS.map((p) => {
                      const off = Math.round((1 - perMonthIn(plan, p, cur) / perMonthIn(plan, 'm1', cur)) * 100);
                      return (
                        <option key={p} value={p}>
                          {MONTHS[p]} {MONTHS[p] === 1 ? 'month' : 'months'}
                          {off > 0 ? ` — save ${off}%` : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>
                <div className="co-seg co-seg--cur" role="tablist" aria-label="Currency">
                  {['INR', 'USD'].map((c) => (
                    <button key={c} type="button" role="tab" aria-selected={cur === c} className={cur === c ? 'is-on' : ''} onClick={() => setCur(c)} title={PAY_METHODS[c]}>
                      {c === 'INR' ? '₹ INR' : '$ USD'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="co-price">
                <div className="co-price__main">
                  {t.periodOff > 0 && <s>{fmtIn(perMonthIn(plan, 'm1', cur), cur)}</s>}
                  <strong>{fmtIn(perMonthIn(plan, period, cur), cur)}</strong>
                  <span>/month</span>
                  {t.periodOff > 0 && <em className="co-save">Save {Math.round((t.periodOff / t.regular) * 100)}%</em>}
                </div>
                <p>
                  {fmtIn(t.base, cur)} billed once for {months} {months === 1 ? 'month' : 'months'}
                  {cur === 'INR' ? ' (incl. 18% GST)' : ''}.
                  {bonusDays ? (
                    <>
                      {' '}
                      <b>+1 year free</b> on top — {months + 12} months of {v.suffix} in total.
                    </>
                  ) : null}
                </p>
                <p className="co-terms">
                  Renewal: nothing renews automatically and no card is saved. When your plan is about to end we’ll remind you; if you choose to continue, you pay the
                  price shown for the period you pick then (today {fmtIn(perMonthIn(plan, 'm1', cur), cur)}/month for 1 month, down to {fmtIn(best.base / 48, cur)}/month for 48 months).
                </p>
              </div>

              {period !== BEST_PERIOD && (
                <div className="co-banner">
                  <div>
                    <b>Unlock the biggest savings</b>
                    <span>
                      48 months for {fmtIn(perMonthIn(plan, BEST_PERIOD, cur), cur)}/month — save {Math.round((1 - perMonthIn(plan, BEST_PERIOD, cur) / perMonthIn(plan, 'm1', cur)) * 100)}% on{' '}
                      {v.suffix}.
                    </span>
                  </div>
                  <button type="button" className="co-btn co-btn--light" onClick={() => setPeriod(BEST_PERIOD)}>
                    Switch to 48 months
                  </button>
                </div>
              )}
            </div>

            <div className="co-card">
              <h3 className="co-sub">Included in {PLAN_NAME[plan]}</h3>
              <ul className="co-benefits">
                {v.features.map((f) => (
                  <li key={f}>
                    <Tick />
                    {f}
                  </li>
                ))}
              </ul>
              <p className="co-small">
                {v.includes}. AI generation credits ({AI_CREDITS[plan]} a month) run during the paid {months} {months === 1 ? 'month' : 'months'}
                {bonusDays ? '; the free extra year includes every editing tool and on-device AI tool' : ''}. Your footage always stays on your device.
              </p>
            </div>
          </section>

          {/* ----------------------------------------------------------- right */}
          <aside className="co-sum" aria-label="Order summary">
            <div className="co-card co-card--sum">
              <h2>Order summary</h2>
              <dl className="co-lines">
                <div>
                  <dt>
                    {PLAN_NAME[plan]}
                    <small>
                      {months} {months === 1 ? 'month' : 'months'} · {fmtIn(perMonthIn(plan, 'm1', cur), cur)}/month regular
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
                      Coupon {coupon.code.toUpperCase()} <small>{coupon.percentOff}% off</small>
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
                  <dt>{cur === 'INR' ? 'GST (18%, included)' : 'Taxes'}</dt>
                  <dd>{cur === 'INR' ? fmtIn(t.tax, cur) : 'None (export of service)'}</dd>
                </div>
              </dl>

              <form className="co-coupon" onSubmit={applyCode}>
                <label htmlFor="co-code">Have a coupon code?</label>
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
                {couponMsg && <p className={`co-msg co-msg--${couponMsg.kind}`}>{couponMsg.text}</p>}
              </form>

              {t.saved > 0 && (
                <p className="co-saved">
                  You save <b>{fmtIn(t.saved, cur)}</b> ({t.pct}%){bonusDays ? ' + 1 year free' : ''}
                </p>
              )}
              <div className="co-total">
                <span>Total to pay</span>
                <strong>{fmtIn(payable, cur)}</strong>
              </div>
              <p className="co-small">
                Access until <b>{fmtDate(accessUntil)}</b>
                {bonusDays ? <> (paid months until {fmtDate(paidUntil)}, then 1 year free)</> : null}. If you already have time on this plan, the new time is added on top.
              </p>

              {!verified && <p className="co-msg co-msg--error">Please verify your email address first — check your inbox (and the spam folder).</p>}
              {blocked && <p className="co-msg co-msg--error">{blocked}</p>}
              {!blocked && lower && <p className="co-msg co-msg--error">You already have a higher plan — it includes everything in {PLAN_NAME[plan]}.</p>}
              {error && <p className={`co-msg co-msg--${error.kind}`}>{error.text}</p>}

              <button type="button" className="co-btn co-btn--grad co-btn--block" disabled={paying || !verified || !!blocked || lower} onClick={pay}>
                <Lock />
                {paying ? 'Opening secure payment…' : isDesktop() ? 'Continue to payment in your browser' : 'Continue to payment'}
              </button>
              <p className="co-small co-small--center">
                Secure payment by Razorpay · {PAY_METHODS[cur]} · one payment, never auto-renewed
                <br />
                <LegalLink slug="billing">Billing Policy</LegalLink> · <LegalLink slug="refunds">Refund Policy</LegalLink> · <LegalLink slug="terms">Terms</LegalLink>
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

function Header() {
  return (
    <header className="co-head">
      <a className="co-brand" href="/">
        <img src="/brand/flare-edit-icon-180.png" alt="" width="28" height="28" />
        <span>FLARE EDIT</span>
      </a>
      <span className="co-secure">
        <Lock /> Secure checkout
      </span>
      <a className="co-back" href="/account.html?view=dashboard">
        Dashboard
      </a>
    </header>
  );
}
