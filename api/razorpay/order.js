/**
 * POST /api/razorpay/order   (Authorization: Bearer <Supabase access token>)
 *   { plan, period: 'm1' | 'm10' | 'm20' | 'm48', currency: 'USD' | 'INR', coupon?, quote? }
 *
 * quote: true  → only the checkout summary (prices, savings, GST, coupon check) — nothing is created.
 * otherwise    → creates a Razorpay order for the full upfront amount.
 *
 * Every amount comes from _lib/prices.js (and a discount code from Supabase › coupons); anything the
 * browser sends about price is ignored. The same plan + period + currency + coupon ordered again within
 * 15 minutes reuses the open order instead of creating a second one (no double charge from double clicks).
 */
import { preflight, handle, json, readJson, HttpError } from '../_lib/http.js';
import { requireUser, getPlan, getProfile, effectiveTier, promotionFor, db } from '../_lib/supabase.js';
import { rzp, keyId } from '../_lib/razorpay.js';
import { normPeriod, normCurrency, quote as makeQuote } from '../_lib/prices.js';
import { findDiscount, discountProblem, findCoupon, isAdmin } from '../_lib/coupons.js';
import { activateFree } from '../_lib/billing.js';

const REUSE_MS = 15 * 60e3;

/**
 * A code that isn't a discount: access codes (a plan for some months, or the administrator code) are
 * redeemed in the Dashboard, never at checkout — say so instead of "not valid". The admin code is
 * only acknowledged for administrator accounts, so its existence isn't revealed to anyone else.
 */
async function notDiscountMessage(code, user) {
  const access = await findCoupon(code).catch(() => null);
  if (access && (access.kind !== 'admin' || isAdmin(user)))
    return 'This is an access code, not a discount. Redeem it on your Dashboard under “Have an access code?” to unlock its plan — nothing to pay.';
  return 'That code isn’t valid.';
}

export const POST = handle(async (request) => {
  const user = await requireUser(request);
  const body = await readJson(request);
  const period = normPeriod(body.period);
  const currency = normCurrency(body.currency);
  const plan = await getPlan(String(body.plan || ''));
  if (!plan) throw new HttpError(400, 'Choose a valid plan.');
  if (plan.tier <= 1) throw new HttpError(400, `${plan.name} is free — it is already included with your account.`);

  // Discount code (optional). In a quote an invalid code is reported, not an error.
  let discount = null;
  let couponError = null;
  const code = String(body.coupon || '').trim();
  if (code) {
    discount = await findDiscount(code);
    couponError = discount ? await discountProblem(discount, user.id, plan.id) : await notDiscountMessage(code, user);
    if (couponError) discount = null;
  }
  const q = makeQuote(plan.id, period, currency, discount?.percentOff || 0);
  if (!q) throw new HttpError(400, 'This plan has no price set.');

  const profile = await getProfile(user.id);
  const tier = await effectiveTier(profile);
  const promo = await promotionFor(profile);
  const blocked =
    profile && profile.plan_id !== 'free' && profile.plan_id !== 'lionz' && !profile.plan_expires_at
      ? 'Your account has permanent FLARE EDIT access — there is nothing to buy.'
      : promo && plan.tier <= promo.tier
        ? `${plan.name} is free on your account until ${new Date(promo.ends_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })} — there is nothing to pay. Upgrade to a higher plan any time.`
        : plan.tier < tier
          ? 'You already have a higher plan. It includes everything in this one.'
          : null;

  if (body.quote) {
    return json({ quote: q, plan: { id: plan.id, name: plan.name, tier: plan.tier }, coupon: code ? { ok: !!discount, percentOff: discount?.percentOff || 0, error: couponError } : null, blocked });
  }
  if (!user.email_confirmed_at && !user.confirmed_at) throw new HttpError(403, 'Please verify your email address before purchasing a plan.');
  if (blocked) throw new HttpError(409, blocked);
  if (code && !discount) throw new HttpError(400, couponError);

  // 100%-off code: nothing to charge (Razorpay can't take ₹0) — activate the plan directly.
  if (q.total === 0) {
    if (!discount || discount.percentOff < 100) throw new HttpError(400, 'This plan has no price set.');
    try {
      const r = await activateFree({ userId: user.id, plan, quote: q, discount });
      return json({ free: true, plan: plan.id, quote: q, ...r });
    } catch (e) {
      if (e.status) throw new HttpError(e.status, e.message);
      throw e;
    }
  }

  const notes = { user_id: user.id, plan_id: plan.id, period, months: String(q.months), product: 'FLARE EDIT', ...(discount ? { coupon_id: discount.id, percent_off: String(discount.percentOff) } : {}) };

  // Reuse an open order for exactly the same purchase (double clicks, a second tab).
  const since = new Date(Date.now() - REUSE_MS).toISOString();
  const open = await db(
    `payments?user_id=eq.${user.id}&plan_id=eq.${plan.id}&status=eq.created&amount_paise=eq.${q.total}&currency=eq.${currency}&created_at=gt.${encodeURIComponent(since)}&select=razorpay_order_id&order=created_at.desc&limit=1`,
  ).catch(() => []);
  let order = null;
  if (open[0]?.razorpay_order_id) {
    const o = await rzp(`/orders/${encodeURIComponent(open[0].razorpay_order_id)}`).catch(() => null);
    if (o && o.status !== 'paid' && o.notes?.period === period && (o.notes?.coupon_id || '') === (discount?.id || '')) order = o;
  }
  if (!order) {
    order = await rzp('/orders', {
      method: 'POST',
      body: { amount: q.total, currency, receipt: `fe_${user.id.slice(0, 8)}_${Date.now().toString(36)}`, notes },
    });
    await db('payments', {
      method: 'POST',
      body: { user_id: user.id, plan_id: plan.id, amount_paise: q.total, currency, status: 'created', razorpay_order_id: order.id },
      prefer: 'return=minimal',
    });
  }

  return json({
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: keyId(), // the public key id only — the secret never leaves the server
    quote: q,
    plan: { id: plan.id, name: plan.name, renewal: plan.tier === tier && !!profile?.plan_expires_at, period, days: q.paidDays + q.bonusDays },
    prefill: { name: profile?.full_name || '', email: user.email || '' },
  });
});

// CORS preflight from the FLARE EDIT Windows app.
export const OPTIONS = preflight;
