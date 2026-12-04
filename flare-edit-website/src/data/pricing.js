/**
 * FLARE EDIT plan prices — display only. The real price is enforced on the server from the
 * Supabase "plans" table (supabase/schema.sql), so changing this file never changes what is charged.
 */
export const PLAN_INR = { lionz: 0, plus: 249, pro: 499, ultra: 999 };
export const PLAN_DAYS = 30; // paid plans run for 30 days; renewing adds 30 more
export const priceOf = (id) => ({ inr: PLAN_INR[id] ?? 0 });
export const isFree = (id) => !PLAN_INR[id];
export const fmtINR = (n) => (n ? '₹' + n.toLocaleString('en-IN') : 'Free');
