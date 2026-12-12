/**
 * FLARE EDIT coupon codes. Access codes unlock a plan (coupons.plan_id — ULTRA by default, e.g. PRO);
 * the admin code always unlocks permanent ULTRA.
 *
 * The codes live in Supabase, table public.coupons, and are managed in the dashboard
 * (Table Editor → coupons), with no deploy needed:
 *   code      — what people type (stored trimmed, upper-case); renaming it keeps the usage count
 *   kind      — 'admin' (permanent ULTRA, verified administrator accounts only) or 'timed'
 *   months    — how long a 'timed' code gives its plan, counted from redemption
 *   plan_id   — which plan a 'timed' code unlocks ('pro' or 'ultra'; default 'ultra')
 *   max_uses  — how many accounts may use the code in total (0 = closed)
 *   active    — off = the code is refused
 * Each account can redeem each code once. Redemptions are recorded in coupon_redemptions (with the
 * coupon id); activation and expiry dates are in subscriptions (source = 'coupon').
 *
 * Until the coupons table exists (supabase/migrations/2026-12-07-coupons.sql), the built-in list
 * below is used. Once it exists, the table is the only source; the built-in list is ignored.
 */
import crypto from 'node:crypto';
import { db } from './supabase.js';

export const COUPON_PLAN = 'ultra';

/** Fallback only (before the coupons table exists): SHA-256 of each code, never the code itself. */
const BUILT_IN = {
  f1c1d8e7e56e098cb7b7369d5b46f84b78ea157ccd3168b797e82afdf0dc331d: { id: 'admin', kind: 'admin', months: null, maxUses: 1 },
  e3df49a5b12ca1aef333fc25943d3c539d8858e7888b4fc6e030130a04ecf8f9: { id: 'ultra-12m', kind: 'timed', months: 12, maxUses: 4 },
  a56e7ba6558054bac04cf46ca2a01b1c3b3411a2f9ccaab63e03b314c70e1c57: { id: 'ultra-6m', kind: 'timed', months: 6, maxUses: 4 },
};

/**
 * The ONLY FLARE EDIT administrator accounts (SHA-256 of the lower-case email, so the addresses
 * aren't published). There is deliberately no environment-variable or database route to add more:
 * changing this list needs a code change and deploy.
 */
const ADMIN_EMAIL_SHA256 = Object.freeze([
  '0decb2a5822a0868816fa066b614d2bd8748cacf1866c81e1f5648c37c7d2a78',
  'd55d33759332efeaa3372c1c01d42fcd491588d1ed2d8e284a9d0b8307c86ad3',
]);

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const normCode = (code) => String(code || '').trim().toUpperCase();
const labelOf = (c) => (c.kind === 'admin' ? 'Administrator access' : `${c.months}-month ${String(c.plan || COUPON_PLAN).toUpperCase()} access`);
const tableMissing = (e) => /\(404\)|PGRST205|Could not find the table|does not exist/.test(String(e?.message || e));

/**
 * The coupon for a typed code, or null when it doesn't exist or is switched off.
 * → { id, hash, kind, months, maxUses, label, fromTable }
 */
export async function findCoupon(code) {
  const hash = sha256(normCode(code));
  let rows;
  try {
    // plan_id (which plan a timed code unlocks) comes from supabase/migrations/2026-12-12-coupon-plans.sql;
    // until that has run, every code unlocks ULTRA as before.
    rows = await db(`coupons?code_hash=eq.${hash}&select=id,kind,months,max_uses,active,plan_id&limit=1`).catch((e) =>
      /plan_id/.test(String(e?.message || e)) ? db(`coupons?code_hash=eq.${hash}&select=id,kind,months,max_uses,active&limit=1`) : Promise.reject(e),
    );
  } catch (e) {
    if (!tableMissing(e)) throw e; // a real database error: don't fall back to old codes
    const b = BUILT_IN[hash];
    return b ? { ...b, plan: COUPON_PLAN, hash, label: labelOf(b), fromTable: false } : null;
  }
  const r = rows[0];
  if (!r || !r.active) return null;
  const kind = r.kind === 'admin' ? 'admin' : 'timed';
  const months = kind === 'admin' ? null : Number(r.months);
  if (kind === 'timed' && !(Number.isInteger(months) && months >= 1)) return null; // misconfigured row
  const plan = kind === 'admin' ? COUPON_PLAN : String(r.plan_id || COUPON_PLAN);
  const c = { id: r.id, hash, kind, months, plan, maxUses: Math.max(0, Number(r.max_uses) || 0), fromTable: true };
  return { ...c, label: labelOf(c) };
}

/** PostgREST filter selecting this coupon's redemptions (by id once the table exists, so renames keep the count). */
export const redemptionFilter = (c) => (c.fromTable ? `coupon_id=eq.${encodeURIComponent(c.id)}` : `code_hash=eq.${c.hash}`);

/**
 * Is this Supabase Auth user an administrator? `user` must come from requireUser(), i.e. from
 * Supabase Auth's /auth/v1/user for the caller's own access token — never from anything the
 * browser typed. The email must be confirmed by Supabase and be on ADMIN_EMAIL_SHA256.
 */
export function isAdmin(user) {
  const email = String(user?.email || '').trim().toLowerCase();
  if (!user?.id || !email || !(user.email_confirmed_at || user.confirmed_at)) return false;
  return ADMIN_EMAIL_SHA256.includes(sha256(email));
}

export function addMonths(from, months) {
  const d = new Date(from);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

/**
 * After timed coupon access ends, give back the paid plan the coupon interrupted.
 * A coupon redeemed while a paid plan was running "pauses" that plan; its remaining time
 * (expiry − redemption time) starts again when the coupon period ends.
 * Returns { plan_id, expires_at } when a plan was restored, otherwise null. Safe to call repeatedly.
 */
export async function restoreAfterCoupon(userId) {
  const [profile] = await db(`profiles?id=eq.${userId}&select=id,plan_id,plan_expires_at`);
  if (!profile) return null;
  const stillRunning = profile.plan_id !== 'free' && profile.plan_id !== 'lionz' && (!profile.plan_expires_at || new Date(profile.plan_expires_at) > new Date());
  if (stillRunning) return null;

  const subs = await db(`subscriptions?user_id=eq.${userId}&select=id,plan_id,source,status,starts_at,expires_at,created_at&order=created_at.desc&limit=25`);
  if (!subs.length || subs[0].source !== 'coupon') return null; // the latest grant must be the coupon
  if (subs[0].expires_at && new Date(subs[0].expires_at) > new Date()) return null;

  // Walk back over the coupon chain (stacked codes) to the grant it replaced.
  let i = 0;
  while (i < subs.length && subs[i].source === 'coupon') i++;
  const paused = subs[i];
  const pausedAt = new Date(subs[i - 1].created_at); // when the first coupon of the chain was redeemed
  if (!paused || paused.source !== 'payment' || paused.status !== 'superseded' || !paused.expires_at) return null;
  const left = new Date(paused.expires_at) - pausedAt;
  if (left <= 60e3) return null;

  const now = new Date();
  const expires = new Date(now.getTime() + left).toISOString();
  await db(`subscriptions?user_id=eq.${userId}&status=eq.active`, { method: 'PATCH', body: { status: 'expired' }, prefer: 'return=minimal' });
  await db('subscriptions', {
    method: 'POST',
    body: { user_id: userId, plan_id: paused.plan_id, source: 'payment', renewal: false, starts_at: now.toISOString(), expires_at: expires },
    prefer: 'return=minimal',
  });
  await db(`profiles?id=eq.${userId}`, {
    method: 'PATCH',
    body: { plan_id: paused.plan_id, plan_started_at: now.toISOString(), plan_expires_at: expires, renewal_reminder_for: null },
    prefer: 'return=minimal',
  });
  return { plan_id: paused.plan_id, expires_at: expires };
}

/**
 * Discount codes for the checkout (coupons.kind = 'discount'): percent_off (1–100; 100 = the plan for free) off the price,
 * optionally only for some plans (coupons.plans, e.g. {pro,ultra}; empty = every paid plan).
 * Same limits as other codes: max_uses accounts in total, once per account, active switch.
 * → { id, hash, percentOff, plans, maxUses } or null (unknown, switched off, or the columns don't exist yet).
 */
export async function findDiscount(code) {
  const c = normCode(code);
  if (!c) return null;
  const hash = sha256(c);
  let rows;
  try {
    rows = await db(`coupons?code_hash=eq.${hash}&kind=eq.discount&select=id,percent_off,plans,max_uses,active&limit=1`);
  } catch {
    return null; // discount columns not added yet (supabase/migrations/2026-12-10-pricing-v3.sql)
  }
  const r = rows?.[0];
  const pct = Math.floor(Number(r?.percent_off) || 0);
  if (!r || !r.active || pct < 1 || pct > 100) return null;
  return { id: r.id, hash, percentOff: pct, plans: Array.isArray(r.plans) && r.plans.length ? r.plans : null, maxUses: Math.max(0, Number(r.max_uses) || 0) };
}

/**
 * Can this account use this discount code on this plan? → null when yes, otherwise the reason (for the checkout).
 */
export async function discountProblem(d, userId, planId) {
  if (d.plans && !d.plans.includes(planId)) return 'This code doesn’t apply to this plan.';
  const mine = await db(`coupon_redemptions?user_id=eq.${userId}&coupon_id=eq.${encodeURIComponent(d.id)}&select=id&limit=1`);
  if (mine.length) return 'You have already used this code.';
  const all = await db(`coupon_redemptions?coupon_id=eq.${encodeURIComponent(d.id)}&select=user_id`);
  if (new Set(all.map((x) => x.user_id)).size >= d.maxUses) return 'This code has reached its limit.';
  return null;
}
