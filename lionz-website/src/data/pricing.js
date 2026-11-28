/**
 * FLARE EDIT plan prices — one place for the website and the editor checkout.
 * INR prices = USD × USD_INR (change the rate here to update every price).
 */
export const USD_INR = 88;
export const PLAN_USD = { lionz: 10, plus: 20, pro: 30, ultra: 50 };
export const priceOf = (id) => ({ usd: PLAN_USD[id], inr: PLAN_USD[id] * USD_INR });
export const fmtUSD = (n) => '$' + n.toLocaleString('en-US');
export const fmtINR = (n) => '₹' + n.toLocaleString('en-IN');
