/**
 * FLARE EDIT plan prices — the ONLY place the server takes a charge amount from.
 * Keep in sync with flare-edit-website/src/data/pricing.js (display only).
 *
 * Every paid plan is sold for 1, 10, 20 or 48 months, charged in full upfront, never renewed
 * automatically. A month = 30 days of access. PLUS and PRO purchases also get BONUS_DAYS free on top
 * (on-device tools only — AI generation credits run during the paid months).
 *
 * Prices are per month, in major units; the charge is perMonth × months, in minor units (cents / paise).
 * INR prices include 18% GST. USD sales to customers abroad are an export of service (no GST).
 */
export const CURRENCY = 'USD';
export const CURRENCIES = ['USD', 'INR'];
export const PERIODS = ['m1', 'm10', 'm20', 'm48'];
export const MONTHS = { m1: 1, m10: 10, m20: 20, m48: 48 };
export const DAYS_PER_MONTH = 30;
export const PERIOD_DAYS = Object.fromEntries(PERIODS.map((p) => [p, MONTHS[p] * DAYS_PER_MONTH]));
export const GST_RATE = { INR: 0.18, USD: 0 };
/** Free time added on top of a PLUS / PRO purchase ("buy PLUS or PRO, get 1 year free"). */
export const BONUS_DAYS = { plus: 365, pro: 365, ultra: 0 };

export const PER_MONTH = {
  INR: {
    plus: { m1: 299, m10: 199, m20: 149, m48: 99 },
    pro: { m1: 599, m10: 399, m20: 299, m48: 199 },
    ultra: { m1: 999, m10: 799, m20: 599, m48: 499 },
  },
  USD: {
    plus: { m1: 4.99, m10: 2.99, m20: 1.99, m48: 1.49 },
    pro: { m1: 8.99, m10: 5.99, m20: 4.99, m48: 2.99 },
    ultra: { m1: 14.99, m10: 11.99, m20: 8.99, m48: 6.99 },
  },
};

/** Prices sold before 2026-12 (monthly / yearly) — only to label old payments. Minor units. */
const LEGACY = {
  USD: { plus: { monthly: 799, yearly: 6399 }, pro: { monthly: 1499, yearly: 11999 }, ultra: { monthly: 2999, yearly: 23999 } },
  INR: { plus: { monthly: 69900, yearly: 559900 }, pro: { monthly: 129900, yearly: 1049900 }, ultra: { monthly: 259900, yearly: 2099900 } },
};

/** Old links say period=monthly / yearly: monthly → 1 month, yearly → 10 months. Anything else → 1 month. */
export const normPeriod = (p) => (PERIODS.includes(p) ? p : p === 'yearly' ? 'm10' : 'm1');
export const normCurrency = (c) => (String(c || '').toUpperCase() === 'INR' ? 'INR' : 'USD');
const minor = (n) => Math.round(n * 100);

/** Full upfront charge in minor units, or null when the plan has no price. */
export function priceFor(planId, period, currency = CURRENCY) {
  const cur = normCurrency(currency);
  const p = normPeriod(period);
  const pm = PER_MONTH[cur][planId]?.[p];
  return pm ? minor(pm * MONTHS[p]) : null;
}

/** Regular (1-month) price × months, minor units — what the same time costs month by month. */
export const regularFor = (planId, period, currency = CURRENCY) => {
  const cur = normCurrency(currency);
  const pm = PER_MONTH[cur][planId]?.m1;
  return pm ? minor(pm * MONTHS[normPeriod(period)]) : null;
};

/**
 * Everything the checkout shows, computed on the server so the browser can't change it.
 * percentOff: an optional discount coupon (validated by the caller). All amounts in minor units.
 */
export function quote(planId, period, currency, percentOff = 0) {
  const cur = normCurrency(currency);
  const p = normPeriod(period);
  const base = priceFor(planId, p, cur);
  if (!base) return null;
  const regular = regularFor(planId, p, cur);
  const pct = Math.max(0, Math.min(100, Math.floor(Number(percentOff) || 0))); // 100 = free (activated without Razorpay)
  const couponOff = Math.round((base * pct) / 100);
  const total = base - couponOff;
  const tax = GST_RATE[cur] ? Math.round(total - total / (1 + GST_RATE[cur])) : 0; // included in the price
  return {
    plan: planId,
    period: p,
    months: MONTHS[p],
    currency: cur,
    perMonth: PER_MONTH[cur][planId][p],
    regular, // 1-month price × months
    base, // price for this period, before a coupon
    periodSaving: regular - base,
    couponPercent: pct,
    couponOff,
    total, // what is charged
    tax, // GST included in total (INR only)
    taxRate: GST_RATE[cur],
    totalSaving: regular - total,
    savingPct: Math.round((1 - total / regular) * 100),
    paidDays: PERIOD_DAYS[p],
    bonusDays: BONUS_DAYS[planId] || 0,
  };
}

/** Which period an order was for: from the Razorpay order notes when present, else from the amount (old orders). */
export function periodOf(planId, amount, currency, notedPeriod) {
  if (PERIODS.includes(notedPeriod)) return notedPeriod;
  const cur = normCurrency(currency);
  for (const p of PERIODS) if (priceFor(planId, p, cur) === Number(amount)) return p;
  const legacy = LEGACY[cur]?.[planId];
  if (legacy && Number(amount) === legacy.yearly) return 'yearly';
  return 'monthly';
}
/** Days of access an order buys (new periods, or the legacy monthly / yearly). */
export const daysOf = (period) => PERIOD_DAYS[period] || (period === 'yearly' ? 365 : DAYS_PER_MONTH);
/** "1 month", "48 months", "1 year" (legacy) … */
export const periodLabel = (period) =>
  MONTHS[period] ? `${MONTHS[period]} month${MONTHS[period] === 1 ? '' : 's'}` : period === 'yearly' ? '1 year' : '1 month';
