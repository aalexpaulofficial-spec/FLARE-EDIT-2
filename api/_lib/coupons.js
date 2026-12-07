/**
 * FLARE EDIT coupon codes — the ONLY codes the server accepts (every earlier code is revoked).
 * Only the SHA-256 of each code (trimmed, upper-case) is stored; the codes themselves never appear
 * in the repository. Every code unlocks FLARE EDIT ULTRA, which includes PLUS and PRO.
 *
 *   admin     — permanent ULTRA, never expires. Only verified administrator accounts may redeem it.
 *   12 months — ULTRA for 12 months from redemption, then the account returns to its correct plan.
 *   6 months  — ULTRA for 6 months from redemption, then the account returns to its correct plan.
 *
 * Each account can redeem each code once, and each code works for at most `maxUses` accounts in
 * total (admin 1, 12-month 4, 6-month 4); once they are taken, everyone else is refused. Redemptions are recorded in coupon_redemptions; the
 * activation and expiry dates are in subscriptions (source = 'coupon').
 */
import crypto from 'node:crypto';
import { db } from './supabase.js';

export const COUPON_PLAN = 'ultra';

export const COUPONS = {
  f1c1d8e7e56e098cb7b7369d5b46f84b78ea157ccd3168b797e82afdf0dc331d: { kind: 'admin', months: null, maxUses: 1, label: 'Administrator access' },
  e3df49a5b12ca1aef333fc25943d3c539d8858e7888b4fc6e030130a04ecf8f9: { kind: 'timed', months: 12, maxUses: 4, label: '12-month access' },
  a56e7ba6558054bac04cf46ca2a01b1c3b3411a2f9ccaab63e03b314c70e1c57: { kind: 'timed', months: 6, maxUses: 4, label: '6-month access' },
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

/**
 * How many accounts may use this code: the number in Supabase (table coupon_limits, editable in the
 * dashboard) wins; the built-in maxUses above is only the fallback if that row/table is missing.
 */
export async function couponLimit(coupon) {
  try {
    const [row] = await db(`coupon_limits?code_hash=eq.${coupon.hash}&select=max_uses&limit=1`);
    if (row && Number.isInteger(row.max_uses) && row.max_uses >= 0) return row.max_uses;
  } catch (e) {
    console.warn('[coupons] limit table unavailable, using built-in limit:', e.message);
  }
  return coupon.maxUses;
}

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const normCode = (code) => String(code || '').trim().toUpperCase();
export const couponFor = (code) => {
  const hash = sha256(normCode(code));
  return COUPONS[hash] ? { hash, ...COUPONS[hash] } : null;
};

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
  const stillRunning = profile.plan_id !== 'lionz' && (!profile.plan_expires_at || new Date(profile.plan_expires_at) > new Date());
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
