/**
 * FLARE EDIT plan prices (USD) — display only. What is charged is decided on the server
 * (api/_lib/prices.js); the browser only sends { plan, period }. Keep the two in sync.
 *   Monthly = 30 days of access, Yearly = 365 days. No auto-renewal.
 */
export const CURRENCY = 'USD';
export const PERIODS = ['monthly', 'yearly'];
export const PERIOD_DAYS = { monthly: 30, yearly: 365 };
export const PLAN_PRICES = {
  lionz: { monthly: 0, yearly: 0 },
  plus: { monthly: 7.99, yearly: 63.99 },
  pro: { monthly: 14.99, yearly: 119.99 },
  ultra: { monthly: 29.99, yearly: 239.99 },
};
/** Monthly price per plan (the headline price). */
export const PLAN_USD = Object.fromEntries(Object.entries(PLAN_PRICES).map(([k, v]) => [k, v.monthly]));
export const PLAN_DAYS = PERIOD_DAYS.monthly;

export const normPeriod = (p) => (p === 'yearly' ? 'yearly' : 'monthly');
export const priceOf = (id, period = 'monthly') => ({ usd: PLAN_PRICES[id]?.[normPeriod(period)] ?? 0 });
export const isFree = (id) => !PLAN_USD[id];
export const fmtUSD = (n) => (n ? '$' + Number(n).toFixed(2) : 'Free');
/** Yearly price spread over 12 months, e.g. 5.33 for PLUS. */
export const yearlyPerMonth = (id) => Math.floor(((PLAN_PRICES[id]?.yearly || 0) / 12) * 100) / 100;
/** Percent saved by paying yearly instead of 12 × monthly. */
export const yearlySaving = (id) => {
  const p = PLAN_PRICES[id];
  return p?.monthly ? Math.round((1 - p.yearly / (p.monthly * 12)) * 100) : 0;
};
/** Format a stored payment amount (minor units) in its own currency — older payments were INR. */
export const fmtMoney = (minor, currency = CURRENCY) =>
  String(currency).toUpperCase() === 'INR' ? '₹' + (minor / 100).toLocaleString('en-IN') : '$' + (minor / 100).toFixed(2);
export const periodLabel = (p) => (normPeriod(p) === 'yearly' ? 'Yearly' : 'Monthly');
