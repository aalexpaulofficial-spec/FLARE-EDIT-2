/**
 * FLARE EDIT plan prices — display only. What is charged is decided on the server
 * (api/_lib/prices.js); the browser only sends { plan, period, currency }. Keep the two in sync.
 *   USD is the primary price; INR is the rupee price for Indian payment methods.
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
/** Rupee prices (charged in INR when the buyer pays in rupees — UPI, RuPay, net banking, wallets). */
export const PLAN_PRICES_INR = {
  lionz: { monthly: 0, yearly: 0 },
  plus: { monthly: 699, yearly: 5599 },
  pro: { monthly: 1299, yearly: 10499 },
  ultra: { monthly: 2599, yearly: 20999 },
};
export const PAY_CURRENCIES = ['USD', 'INR'];
export const normCurrency = (c) => (String(c || '').toUpperCase() === 'INR' ? 'INR' : 'USD');
export const fmtINR = (n) => (n ? '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 }) : 'Free');
/** Price of a plan in a currency (major units). */
export const priceIn = (id, period = 'monthly', currency = 'USD') =>
  (normCurrency(currency) === 'INR' ? PLAN_PRICES_INR : PLAN_PRICES)[id]?.[normPeriod(period)] ?? 0;
export const fmtIn = (n, currency = 'USD') => (normCurrency(currency) === 'INR' ? fmtINR(n) : fmtUSD(n));
/**
 * Genuine yearly saving against paying monthly for 12 months, in a currency:
 * { was: 12 × monthly, now: yearly, saved, pct }. Nothing else is ever shown struck through.
 */
export function yearlyDeal(id, currency = 'USD') {
  const m = priceIn(id, 'monthly', currency);
  const y = priceIn(id, 'yearly', currency);
  if (!m || !y) return null;
  const was = Math.round(m * 12 * 100) / 100;
  return { was, now: y, saved: Math.round((was - y) * 100) / 100, pct: Math.round((1 - y / was) * 100) };
}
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

/** Monthly price per plan (the headline price). */
export const PLAN_USD = Object.fromEntries(Object.entries(PLAN_PRICES).map(([k, v]) => [k, v.monthly]));
export const PLAN_DAYS = PERIOD_DAYS.monthly;

export const normPeriod = (p) => (p === 'yearly' ? 'yearly' : 'monthly');
export const priceOf = (id, period = 'monthly') => ({ usd: PLAN_PRICES[id]?.[normPeriod(period)] ?? 0, inr: PLAN_PRICES_INR[id]?.[normPeriod(period)] ?? 0 });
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
