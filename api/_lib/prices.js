/**
 * FLARE EDIT plan prices — the ONLY place the server takes a charge amount from.
 * Minor units (USD cents / INR paise). Monthly = 30 days, Yearly = 365 days.
 * The browser only sends { plan, period, currency }; the amount always comes from here.
 * USD is the primary price; INR is the rupee price for Indian payment methods (UPI, RuPay,
 * net banking, wallets), set close to the USD price. Keep in sync with
 * flare-edit-website/src/data/pricing.js (display only).
 */
export const CURRENCY = 'USD';
export const CURRENCIES = ['USD', 'INR'];
export const PERIOD_DAYS = { monthly: 30, yearly: 365 };
export const PRICES = {
  USD: {
    plus: { monthly: 799, yearly: 6399 },
    pro: { monthly: 1499, yearly: 11999 },
    ultra: { monthly: 2999, yearly: 23999 },
  },
  INR: {
    plus: { monthly: 69900, yearly: 559900 },
    pro: { monthly: 129900, yearly: 1049900 },
    ultra: { monthly: 259900, yearly: 2099900 },
  },
};

export const normPeriod = (p) => (p === 'yearly' ? 'yearly' : 'monthly');
export const normCurrency = (c) => (String(c || '').toUpperCase() === 'INR' ? 'INR' : 'USD');
export const priceFor = (planId, period, currency = CURRENCY) => PRICES[normCurrency(currency)][planId]?.[normPeriod(period)] ?? null;

/** Which billing period a stored order amount belongs to (amounts are unique per plan and currency). */
export function periodOf(planId, amount, currency) {
  const table = PRICES[String(currency || '').toUpperCase()];
  const p = table?.[planId];
  if (!p) return 'monthly';
  return Number(amount) === p.yearly ? 'yearly' : 'monthly';
}
