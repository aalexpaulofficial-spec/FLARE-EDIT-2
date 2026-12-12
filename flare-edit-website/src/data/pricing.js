/**
 * FLARE EDIT plan prices — display only. What is charged is decided on the server
 * (api/_lib/prices.js); the browser only sends { plan, period, currency, coupon }. Keep the two in sync.
 *
 * Every paid plan is sold for 1, 10, 20 or 48 months, paid once upfront, never renewed automatically.
 * 1 month = 30 days. PLUS and PRO include 1 extra year free on top (on-device tools; AI credits run
 * during the paid months). INR prices include 18% GST.
 */
export const CURRENCY = 'USD';
export const PERIODS = ['m1', 'm10', 'm20', 'm48'];
export const MONTHS = { m1: 1, m10: 10, m20: 20, m48: 48 };
export const PERIOD_DAYS = Object.fromEntries(PERIODS.map((p) => [p, MONTHS[p] * 30]));
export const BEST_PERIOD = 'm48';
/** Launch offer: new accounts can claim PLUS free for 1 year until this moment (31 Dec 2026, 11:59:59 PM IST).
 *  Same date as FREE_YEAR_OFFER_ENDS in api/account/welcome.js — the server stops the claim then. */
export const FREE_YEAR_OFFER_ENDS = '2026-12-31T23:59:59+05:30';

export const BONUS_DAYS = { plus: 365, pro: 365, ultra: 0 };
export const GST_RATE = { INR: 0.18, USD: 0 };
/** AI generation credits a month (FLARE VISION / FLARE MOTION) — same as api/_lib/credits.js. */
export const AI_CREDITS = { free: 0, plus: 20, pro: 60, ultra: 200 };

export const PER_MONTH = {
  INR: {
    free: { m1: 0, m10: 0, m20: 0, m48: 0 },
    plus: { m1: 299, m10: 199, m20: 149, m48: 99 },
    pro: { m1: 599, m10: 399, m20: 299, m48: 199 },
    ultra: { m1: 999, m10: 799, m20: 599, m48: 499 },
  },
  USD: {
    free: { m1: 0, m10: 0, m20: 0, m48: 0 },
    plus: { m1: 4.99, m10: 2.99, m20: 1.99, m48: 1.49 },
    pro: { m1: 8.99, m10: 5.99, m20: 4.99, m48: 2.99 },
    ultra: { m1: 14.99, m10: 11.99, m20: 8.99, m48: 6.99 },
  },
};

export const PAY_CURRENCIES = ['USD', 'INR'];
export const normCurrency = (c) => (String(c || '').toUpperCase() === 'INR' ? 'INR' : 'USD');
/** Old links say monthly / yearly → 1 month / 10 months. */
export const normPeriod = (p) => (PERIODS.includes(p) ? p : p === 'yearly' ? 'm10' : p === 'monthly' ? 'm1' : BEST_PERIOD);
const round2 = (n) => Math.round(n * 100) / 100;

/** Price per month for a plan and period (major units). */
export const perMonthIn = (id, period = BEST_PERIOD, currency = 'USD') => PER_MONTH[normCurrency(currency)][id]?.[normPeriod(period)] ?? 0;
/** Full upfront charge for a plan and period (major units). */
export const priceIn = (id, period = BEST_PERIOD, currency = 'USD') => round2(perMonthIn(id, period, currency) * MONTHS[normPeriod(period)]);
/** The regular (1-month) price × months — the genuine "was" price. */
export const regularIn = (id, period = BEST_PERIOD, currency = 'USD') => round2(perMonthIn(id, 'm1', currency) * MONTHS[normPeriod(period)]);
/** Genuine saving vs paying the 1-month price every month: { was, now, saved, pct } or null. */
export function dealIn(id, period = BEST_PERIOD, currency = 'USD') {
  const now = priceIn(id, period, currency);
  const was = regularIn(id, period, currency);
  if (!now || !was || now >= was) return null;
  return { was, now, saved: round2(was - now), pct: Math.round((1 - now / was) * 100) };
}
export const periodLabel = (p) => {
  const m = MONTHS[normPeriod(p)];
  return `${m} month${m === 1 ? '' : 's'}`;
};

export const fmtINR = (n) => (n ? '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : 'Free');
export const fmtUSD = (n) => (n ? '$' + Number(n).toFixed(2) : 'Free');
export const fmtIn = (n, currency = 'USD') => (normCurrency(currency) === 'INR' ? fmtINR(n) : fmtUSD(n));
/** Minor units (paise / cents) → "₹4,752" / "$71.52". */
export const fmtMinor = (minor, currency = 'USD') => fmtIn((Number(minor) || 0) / 100, currency);

/** Payment currency remembered on this device (?cur=INR on a link wins). */
export function payCurrency() {
  try {
    const q = new URLSearchParams(location.search).get('cur');
    if (q) return normCurrency(q);
    return normCurrency(localStorage.getItem('fe.payCurrency'));
  } catch {
    return 'USD';
  }
}
export function setPayCurrency(c) {
  try {
    localStorage.setItem('fe.payCurrency', normCurrency(c));
  } catch {
    /* private mode */
  }
}
export const PAY_METHODS = { USD: 'Visa · Mastercard · Amex (international cards)', INR: 'UPI · cards · net banking · wallets' };

/** Where every "Choose plan" button goes: the checkout page (sign-in first when needed). */
export const checkoutUrl = (plan, period = BEST_PERIOD, currency = 'USD') =>
  `/account.html?view=checkout&plan=${encodeURIComponent(plan)}&period=${normPeriod(period)}&cur=${normCurrency(currency)}`;

/* ---- Compatibility for older screens (USD, 1-month = the regular price) ---- */
export const PLAN_PRICES = Object.fromEntries(Object.entries(PER_MONTH.USD).map(([k, v]) => [k, { ...v, monthly: v.m1 }]));
export const PLAN_USD = Object.fromEntries(Object.entries(PER_MONTH.USD).map(([k, v]) => [k, v.m1]));
export const PLAN_DAYS = 30;
export const priceOf = (id, period = 'm1') => ({ usd: priceIn(id, period, 'USD'), inr: priceIn(id, period, 'INR') });
export const isFree = (id) => !PLAN_USD[id];
/** Lowest monthly price (48 months), e.g. 1.49 for PLUS. */
export const lowestPerMonth = (id, currency = 'USD') => perMonthIn(id, BEST_PERIOD, currency);
/** Biggest genuine saving in percent (48 months vs 1 month). */
export const bestSaving = (id, currency = 'USD') => dealIn(id, BEST_PERIOD, currency)?.pct || 0;
/** Format a stored payment amount (minor units) in its own currency — older payments were INR. */
export const fmtMoney = (minor, currency = CURRENCY) =>
  String(currency).toUpperCase() === 'INR' ? '₹' + (minor / 100).toLocaleString('en-IN') : '$' + (minor / 100).toFixed(2);
