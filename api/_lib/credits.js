/**
 * FLARE AI generation credits (FLARE VISION images / FLARE MOTION video, billed to us by fal.ai).
 * 1 credit ≈ $0.01 of worst-case model cost. Credits reset every calendar month (UTC), never roll over,
 * and are counted in Supabase (public.ai_usage, function spend_ai_credits) — never in the browser.
 *
 *   FREE 0 · PLUS 20 · PRO 60 · ULTRA 200 a month
 *   image = 1 credit · 5-second 480p video = 20 · 5-second 720p video (or video edit) = 40
 *
 * Credits run only while the account has paid time (profiles.ai_credits_until — the paid days of a
 * purchase, not the free bonus year). A free promotion (e.g. PLUS free for a year) gives on-device tools
 * only, no credits. Administrator accounts are not limited.
 */
import { db, rpc, getPlan } from './supabase.js';
import { isAdmin } from './coupons.js';

export const MONTHLY_CREDITS = { 1: 0, 2: 20, 3: 60, 4: 200 };
export const COST = { image: 1, video480: 20, video720: 40 };
/** What each plan may generate. */
export const GEN_ACCESS = {
  1: { vision: false, motion: false, res: [], edit: false },
  2: { vision: true, motion: true, res: ['480p'], edit: false },
  3: { vision: true, motion: true, res: ['480p', '720p'], edit: false },
  4: { vision: true, motion: true, res: ['480p', '720p'], edit: true },
};

const monthStart = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);
const nextMonth = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString();

/** The tier the account PAYS for (or got by coupon) — a promotion doesn't count. */
async function paidTier(profile) {
  if (!profile || (profile.plan_expires_at && new Date(profile.plan_expires_at) <= new Date())) return 1;
  return (await getPlan(profile.plan_id))?.tier || 1;
}

/**
 * Credit status for an account: { tier, limit, used, remaining, resetsAt, until, unlimited, access, ready }.
 * `tier` is the generation tier (paid plan, with credits still running); `ready` false = credits table missing.
 */
export async function creditStatus(user, profile) {
  const admin = isAdmin(user);
  let tier = await paidTier(profile);
  // Credits stop when the paid days end (a PLUS / PRO bonus year has none). Coupon / older plans: until the plan ends.
  const until = profile?.ai_credits_until || profile?.plan_expires_at || null;
  if (!admin && tier > 1 && profile?.ai_credits_until && new Date(profile.ai_credits_until) <= new Date()) tier = 1;
  const limit = admin ? Infinity : MONTHLY_CREDITS[tier] || 0;
  let used = 0;
  let ready = true;
  try {
    const rows = await db(`ai_usage?user_id=eq.${profile?.id || user.id}&month=eq.${monthStart()}&select=used`);
    used = Number(rows?.[0]?.used) || 0;
  } catch {
    ready = false;
  }
  return {
    tier: admin ? 4 : tier,
    limit: admin ? null : limit,
    used,
    remaining: admin ? null : Math.max(0, limit - used),
    unlimited: admin,
    resetsAt: nextMonth(),
    until: admin ? null : until,
    access: GEN_ACCESS[admin ? 4 : tier],
    ready,
  };
}

/** Cost of a request in credits. */
export function costOf(model, settings = {}) {
  if (model === 'vision') return COST.image * Math.max(1, Math.min(4, Number(settings.count) || 1));
  return settings.resolution === '480p' ? COST.video480 : COST.video720;
}

/**
 * Take `cost` credits atomically (the database refuses if it would go over the limit).
 * → remaining credits. Throws a readable Error when there aren't enough.
 */
export async function spendCredits(userId, cost, status) {
  if (status.unlimited) return null;
  if (!status.ready) throw new Error('AI credits aren’t set up on the server yet. Please try again later.');
  const used = await rpc('spend_ai_credits', { p_user: userId, p_month: monthStart(), p_cost: cost, p_limit: status.limit });
  if (used === null || used === undefined || used === -1) {
    throw new Error(`Not enough AI credits: this needs ${cost} and you have ${status.remaining} left this month. Credits reset on ${new Date(status.resetsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}.`);
  }
  return Math.max(0, status.limit - Number(used));
}

/** Give credits back when the model service refused the request (nothing was generated). */
export async function refundCredits(userId, cost, status) {
  if (status.unlimited || !status.ready) return;
  await rpc('refund_ai_credits', { p_user: userId, p_month: monthStart(), p_cost: cost }).catch((e) => console.error('[credits refund]', e.message));
}
