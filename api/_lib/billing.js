/**
 * Payment finalisation shared by /api/razorpay/verify (browser callback) and /api/razorpay/webhook.
 * Whichever arrives first activates the plan; the other becomes a no-op (status guard + per-payment idempotency).
 */
import { randomUUID } from 'node:crypto';
import { db, one, rpc, getProfile, getPlan, notify } from './supabase.js';
import { rzp } from './razorpay.js';
import { sendEmail } from './email.js';
import * as T from './templates.js';
import { periodOf, daysOf, BONUS_DAYS, GST_RATE, DAYS_PER_MONTH } from './prices.js';

const receiptNo = () => {
  const d = new Date();
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  return `FE-${ymd}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
};

/**
 * Confirm a Razorpay payment against our order and activate the plan.
 * Re-checks with Razorpay's API: the payment must belong to the order, be captured, and match the
 * amount we stored when the order was created (which came from public.plans — never from the browser).
 */
export async function finalizePayment(orderId, paymentId) {
  const row = await one(`payments?razorpay_order_id=eq.${encodeURIComponent(orderId)}&select=*`);
  if (!row) throw new Error(`Unknown order ${orderId}`);
  if (row.status === 'paid' || row.status === 'refunded') return { already: true, row };

  let pay = await rzp(`/payments/${encodeURIComponent(paymentId)}`);
  if (pay.order_id !== orderId) throw new Error('Payment does not belong to this order');
  if (pay.status === 'authorized') {
    pay = await rzp(`/payments/${encodeURIComponent(paymentId)}/capture`, { method: 'POST', body: { amount: row.amount_paise, currency: row.currency } });
  }
  if (pay.status !== 'captured') throw new Error(`Payment not captured (status: ${pay.status})`);
  if (Number(pay.amount) !== Number(row.amount_paise) || pay.currency !== row.currency) throw new Error('Payment amount mismatch');

  // Status guard: only one caller flips created/failed → paid.
  const receipt = receiptNo();
  const updated = await db(`payments?id=eq.${row.id}&status=neq.paid`, {
    method: 'PATCH',
    body: { status: 'paid', razorpay_payment_id: paymentId, method: pay.method || null, paid_at: new Date().toISOString(), receipt_no: receipt, failure_reason: null },
    prefer: 'return=representation',
  });
  if (!updated?.length) return { already: true, row };
  const paid = updated[0];

  // The order's own notes (written by our server when the order was created) say which period and coupon it was for.
  const notes = (await rzp(`/orders/${encodeURIComponent(orderId)}`).catch(() => null))?.notes || {};
  const period = periodOf(row.plan_id, row.amount_paise, row.currency, notes.period);
  const paidDays = daysOf(period);
  const isNew = !['monthly', 'yearly'].includes(period); // 2026-12 durations get the PLUS / PRO bonus year
  const bonusDays = isNew ? BONUS_DAYS[row.plan_id] || 0 : 0;

  const act = await rpc('activate_plan', { p_user: row.user_id, p_plan: row.plan_id, p_source: 'payment', p_payment: row.id });
  // activate_plan adds the plan's 30 days; the rest of the paid period and the free bonus are added here (once — not on a duplicate).
  const extraDays = paidDays + bonusDays - DAYS_PER_MONTH;
  if (act.expires_at && !act.duplicate && extraDays > 0) {
    const exp = new Date(new Date(act.expires_at).getTime() + extraDays * 864e5).toISOString();
    await db(`profiles?id=eq.${row.user_id}`, { method: 'PATCH', body: { plan_expires_at: exp }, prefer: 'return=minimal' });
    await db(`subscriptions?id=eq.${act.subscription_id}`, { method: 'PATCH', body: { expires_at: exp }, prefer: 'return=minimal' });
    act.expires_at = exp;
  }
  // AI generation credits run for the paid days only (not the bonus year), added after any credit time still left.
  if (!act.duplicate) {
    try {
      const [cur] = await db(`profiles?id=eq.${row.user_id}&select=ai_credits_until`);
      const from = Math.max(Date.now(), cur?.ai_credits_until ? new Date(cur.ai_credits_until).getTime() : 0);
      await db(`profiles?id=eq.${row.user_id}`, { method: 'PATCH', body: { ai_credits_until: new Date(from + paidDays * 864e5).toISOString() }, prefer: 'return=minimal' });
    } catch (e) {
      console.warn('[ai credits] profiles.ai_credits_until missing — run supabase/migrations/2026-12-10-pricing-v3.sql', e.message);
    }
  }
  // A discount code used on this order counts as redeemed now that it is paid.
  if (notes.coupon_id && !act.duplicate) {
    const hash = (await db(`coupons?id=eq.${encodeURIComponent(notes.coupon_id)}&select=code_hash`).catch(() => []))[0]?.code_hash || 'discount:' + notes.coupon_id;
    await db('coupon_redemptions', { method: 'POST', body: { user_id: row.user_id, plan_id: row.plan_id, coupon_id: notes.coupon_id, code_hash: hash }, prefer: 'return=minimal' }).catch((e) =>
      console.error('[coupon redemption]', e.message),
    );
  }
  const taxPaise = GST_RATE[row.currency] ? Math.round(row.amount_paise - row.amount_paise / (1 + GST_RATE[row.currency])) : 0;

  const [profile, plan] = await Promise.all([getProfile(row.user_id), getPlan(row.plan_id)]);
  const name = profile?.full_name;
  await notify(row.user_id, 'payment', `Payment received — ${T.money(row.amount_paise, row.currency)}`, `Receipt ${receipt} for ${plan.name}.`);
  await notify(row.user_id, 'plan', act.renewal ? `${plan.name} renewed` : `${plan.name} activated`, act.expires_at ? `Valid until ${T.date(act.expires_at)}.` : 'Enjoy every feature.');
  await Promise.all([
    sendEmail({
      to: profile?.email,
      userId: row.user_id,
      kind: 'payment_receipt',
      template: T.paymentReceipt({ name, planName: plan.name, amountPaise: row.amount_paise, currency: row.currency, period, receiptNo: receipt, paymentId, orderId, paidAt: paid.paid_at, method: pay.method, bonusDays, taxPaise, couponPercent: Number(notes.percent_off) || 0, expiresAt: act.expires_at }),
    }),
    sendEmail({
      to: profile?.email,
      userId: row.user_id,
      kind: act.renewal ? 'plan_renewed' : 'plan_activated',
      template: T.planActivated({ name, planId: plan.id, planName: plan.name, expiresAt: act.expires_at, renewal: act.renewal, kind: 'paid', paidLine: T.paidLine({ planName: plan.name, period, bonusDays, amountPaise: row.amount_paise, currency: row.currency, receiptNo: receipt }) }),
    }),
  ]);
  return { already: false, row: paid, activation: act };
}

/**
 * A 100%-off discount code: nothing to charge, so Razorpay is skipped and the plan is activated here.
 * The code is recorded as redeemed FIRST (same race guard as /api/coupon): if the same account sends it
 * twice at once, or two accounts take its last place, only the earliest redemption wins.
 * A ₹0 / $0 row is written to payments (method 'coupon') so it shows in Billing with a receipt number.
 */
export async function activateFree({ userId, plan, quote, discount }) {
  const hash = discount.hash;
  const [mine] = await db('coupon_redemptions', { method: 'POST', body: { user_id: userId, plan_id: plan.id, coupon_id: discount.id, code_hash: hash }, prefer: 'return=representation' });
  const drop = () => db(`coupon_redemptions?id=eq.${mine.id}`, { method: 'DELETE', prefer: 'return=minimal' });
  const all = await db(`coupon_redemptions?coupon_id=eq.${encodeURIComponent(discount.id)}&select=id,user_id&order=created_at.asc,id.asc`);
  const firstOfMine = all.find((r) => r.user_id === userId);
  const order = [...new Set(all.map((r) => r.user_id))];
  if (firstOfMine?.id !== mine.id) {
    await drop();
    throw Object.assign(new Error('You have already used this code.'), { status: 409 });
  }
  if (order.indexOf(userId) >= discount.maxUses) {
    await drop();
    throw Object.assign(new Error('This code has reached its limit.'), { status: 409 });
  }

  const receipt = receiptNo();
  const now = new Date().toISOString();
  let row;
  let act;
  try {
    [row] = await db('payments', {
      method: 'POST',
      body: { user_id: userId, plan_id: plan.id, amount_paise: 0, currency: quote.currency, status: 'paid', razorpay_order_id: `free_${randomUUID()}`, method: 'coupon', paid_at: now, receipt_no: receipt },
      prefer: 'return=representation',
    });
    act = await rpc('activate_plan', { p_user: userId, p_plan: plan.id, p_source: 'payment', p_payment: row.id });
  } catch (e) {
    if (row) await db(`payments?id=eq.${row.id}`, { method: 'DELETE', prefer: 'return=minimal' }).catch(() => {});
    await drop().catch(() => {});
    throw e;
  }
  const period = quote.period;
  const paidDays = daysOf(period);
  const bonusDays = BONUS_DAYS[plan.id] || 0;
  const extraDays = paidDays + bonusDays - DAYS_PER_MONTH;
  if (act.expires_at && !act.duplicate && extraDays > 0) {
    const exp = new Date(new Date(act.expires_at).getTime() + extraDays * 864e5).toISOString();
    await db(`profiles?id=eq.${userId}`, { method: 'PATCH', body: { plan_expires_at: exp }, prefer: 'return=minimal' });
    await db(`subscriptions?id=eq.${act.subscription_id}`, { method: 'PATCH', body: { expires_at: exp }, prefer: 'return=minimal' });
    act.expires_at = exp;
  }
  try {
    const [cur] = await db(`profiles?id=eq.${userId}&select=ai_credits_until`);
    const from = Math.max(Date.now(), cur?.ai_credits_until ? new Date(cur.ai_credits_until).getTime() : 0);
    await db(`profiles?id=eq.${userId}`, { method: 'PATCH', body: { ai_credits_until: new Date(from + paidDays * 864e5).toISOString() }, prefer: 'return=minimal' });
  } catch (e) {
    console.warn('[ai credits]', e.message);
  }

  const profile = await getProfile(userId);
  await notify(userId, 'plan', act.renewal ? `${plan.name} renewed` : `${plan.name} activated`, `With a 100% discount code — nothing was charged.${act.expires_at ? ` Valid until ${T.date(act.expires_at)}.` : ''}`);
  await sendEmail({
    to: profile?.email,
    userId,
    kind: act.renewal ? 'plan_renewed' : 'plan_activated',
    template: T.planActivated({ name: profile?.full_name, planId: plan.id, planName: plan.name, expiresAt: act.expires_at, renewal: act.renewal, kind: 'code', paidLine: `${T.paidLine({ planName: plan.name, period, bonusDays, amountPaise: 0, currency: quote.currency, receiptNo: receipt })} 100% discount code — nothing was charged.` }),
  });
  return { receipt, expiresAt: act.expires_at || null, renewal: !!act.renewal };
}

/** Record a failed payment (from the webhook) and tell the user. */
export async function markFailed(orderId, paymentId, reason) {
  const row = await one(`payments?razorpay_order_id=eq.${encodeURIComponent(orderId)}&select=*`);
  if (!row || row.status === 'paid' || row.status === 'refunded') return;
  const wasFailed = row.status === 'failed' && row.razorpay_payment_id === paymentId;
  await db(`payments?id=eq.${row.id}&status=neq.paid`, {
    method: 'PATCH',
    body: { status: 'failed', razorpay_payment_id: paymentId || row.razorpay_payment_id, failure_reason: reason || 'Payment failed' },
    prefer: 'return=minimal',
  });
  if (wasFailed) return;
  const [profile, plan] = await Promise.all([getProfile(row.user_id), getPlan(row.plan_id)]);
  await notify(row.user_id, 'payment', 'Payment failed', `${plan?.name || 'Plan'} — ${reason || 'the payment did not go through'}. No plan change was made.`);
  await sendEmail({
    to: profile?.email,
    userId: row.user_id,
    kind: 'payment_failed',
    template: T.paymentFailed({ name: profile?.full_name, planName: plan?.name || 'FLARE EDIT', amountPaise: row.amount_paise, currency: row.currency, reason }),
  });
}
