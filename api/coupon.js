/**
 * POST /api/coupon  { code }   (signed-in, verified users only)
 * Redeems one of the FLARE EDIT coupon codes (_lib/coupons.js). Each code unlocks its own plan
 * (Supabase › coupons.plan_id — ULTRA by default, e.g. PRO); the plan the browser sends is ignored.
 *   admin code  → permanent access, administrators only
 *   timed codes → their number of months from redemption (stacked on time already owned on the same plan)
 * Each account can use each code once, and each code only for its first `maxUses` accounts.
 */
import { preflight, handle, json, readJson, HttpError } from './_lib/http.js';
import { requireUser, getPlan, getProfile, effectiveTier, rpc, db, notify } from './_lib/supabase.js';
import { sendEmail } from './_lib/email.js';
import * as T from './_lib/templates.js';
import { findCoupon, findDiscount, redemptionFilter, isAdmin, addMonths } from './_lib/coupons.js';

export const POST = handle(async (request) => {
  const user = await requireUser(request);
  const { code } = await readJson(request);
  if (!String(code || '').trim()) throw new HttpError(400, 'Enter a coupon code.');
  if (!user.email_confirmed_at && !user.confirmed_at) throw new HttpError(403, 'Please verify your email address before using a coupon.');

  const coupon = await findCoupon(code); // Supabase › coupons (code, months, max_uses, active)
  if (!coupon) {
    // Discount codes only work at checkout, on a paid plan — point there instead of "not valid".
    if (await findDiscount(code).catch(() => null)) throw new HttpError(400, 'This is a discount code for the checkout. Choose a plan, then enter it under “Discount code” on the payment page.');
    throw new HttpError(400, 'That coupon code isn’t valid.');
  }
  if (coupon.kind === 'admin' && !isAdmin(user)) throw new HttpError(403, 'That coupon code isn’t valid.'); // don't reveal it exists

  const which = redemptionFilter(coupon);
  const used = await db(`coupon_redemptions?user_id=eq.${user.id}&${which}&select=id&limit=1`);
  if (used.length) throw new HttpError(409, 'You have already used this coupon code on this account.');
  const LIMIT_MSG = 'This coupon code has reached its limit and can’t be used any more.';
  const limit = coupon.maxUses; // Supabase › coupons.max_uses
  const taken = await db(`coupon_redemptions?${which}&select=user_id`);
  if (new Set(taken.map((r) => r.user_id)).size >= limit) throw new HttpError(409, LIMIT_MSG);

  const plan = await getPlan(coupon.plan);
  if (!plan) throw new HttpError(500, 'Plan not available.');
  const profile = await getProfile(user.id);
  if (profile && profile.plan_id !== 'free' && profile.plan_id !== 'lionz' && !profile.plan_expires_at)
    throw new HttpError(409, 'Your account already has permanent FLARE EDIT access — this code isn’t needed.');
  // Never swap a running higher plan for a lower one (e.g. a PRO code on an ULTRA account).
  if ((await effectiveTier(profile)) > plan.tier) throw new HttpError(409, `You already have a higher plan than ${plan.name}. Keep this code for later, or share it with someone else.`);

  // Timed codes stack on time the account already has on the same plan; otherwise they start now.
  const now = new Date();
  const ownExp = profile?.plan_id === plan.id && profile.plan_expires_at ? new Date(profile.plan_expires_at) : null;
  const from = ownExp && ownExp > now ? ownExp : now;
  const expires = coupon.months ? addMonths(from, coupon.months).toISOString() : null;

  // Record the redemption first: if the same code is sent twice at once, only the earliest row wins.
  const [mine] = await db('coupon_redemptions', { method: 'POST', body: { user_id: user.id, plan_id: plan.id, code_hash: coupon.hash, ...(coupon.fromTable ? { coupon_id: coupon.id } : {}) }, prefer: 'return=representation' });
  const drop = () => db(`coupon_redemptions?id=eq.${mine.id}`, { method: 'DELETE', prefer: 'return=minimal' });
  const rows = await db(`coupon_redemptions?user_id=eq.${user.id}&${which}&select=id&order=created_at.asc,id.asc`);
  if (rows[0]?.id !== mine.id) {
    await drop();
    throw new HttpError(409, 'You have already used this coupon code on this account.');
  }
  // Same for the code's total limit: count accounts in redemption order; if this one landed past
  // the limit (two people redeeming the last place at once), the later one is refused.
  const all = await db(`coupon_redemptions?${which}&select=id,user_id&order=created_at.asc,id.asc`);
  const order = [...new Set(all.map((r) => r.user_id))];
  if (order.indexOf(user.id) >= limit) {
    await drop();
    throw new HttpError(409, LIMIT_MSG);
  }

  let act;
  try {
    act = await rpc('activate_plan', { p_user: user.id, p_plan: plan.id, p_source: 'coupon', p_payment: null });
    // activate_plan grants the plan's normal 30 days — set the coupon's own period instead.
    await db(`profiles?id=eq.${user.id}`, { method: 'PATCH', body: { plan_expires_at: expires, renewal_reminder_for: null }, prefer: 'return=minimal' });
    await db(`subscriptions?id=eq.${act.subscription_id}`, { method: 'PATCH', body: { expires_at: expires }, prefer: 'return=minimal' });
  } catch (e) {
    await drop().catch(() => {});
    throw e;
  }

  const until = expires ? `valid until ${T.date(expires)}` : 'no expiry';
  await notify(user.id, 'plan', `${plan.name} unlocked`, `${coupon.label} — ${until}. ${plan.id === 'ultra' ? 'PLUS, PRO and ULTRA features are all included.' : `Everything in ${plan.name} is included.`}`);
  await sendEmail({
    to: profile?.email || user.email,
    userId: user.id,
    kind: 'plan_activated',
    template: T.planActivated({ name: profile?.full_name, planId: plan.id, planName: plan.name, expiresAt: expires, renewal: false, kind: 'code', paidLine: `Unlocked with an access code${coupon.months ? ` · ${coupon.months} ${coupon.months === 1 ? 'month' : 'months'}` : ''} · nothing was charged.` }),
  });
  return json({ ok: true, plan: plan.id, kind: coupon.kind, months: coupon.months, expiresAt: expires });
});

// CORS preflight from the FLARE EDIT Windows app.
export const OPTIONS = preflight;
