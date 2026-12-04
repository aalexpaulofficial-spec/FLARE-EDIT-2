/**
 * FLARE EDIT plan prices — the ONLY place the server takes a charge amount from.
 * USD, in cents. Monthly = 30 days, Yearly = 365 days. The browser only sends { plan, period }.
 * Keep in sync with flare-edit-website/src/data/pricing.js (display only).
 */
export const CURRENCY = 'USD';
export const PERIOD_DAYS = { monthly: 30, yearly: 365 };
export const PRICES = {
  plus: { monthly: 799, yearly: 6399 },
  pro: { monthly: 1499, yearly: 11999 },
  ultra: { monthly: 2999, yearly: 23999 },
};

export const normPeriod = (p) => (p === 'yearly' ? 'yearly' : 'monthly');
export const priceFor = (planId, period) => PRICES[planId]?.[normPeriod(period)] ?? null;

/** Which billing period a stored order amount belongs to (amounts are unique per plan). */
export function periodOf(planId, amount, currency) {
  const p = PRICES[planId];
  if (!p || currency !== CURRENCY) return 'monthly';
  return Number(amount) === p.yearly ? 'yearly' : 'monthly';
}
