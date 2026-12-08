/**
 * Payment finalisation shared by /api/razorpay/verify (browser callback) and /api/razorpay/webhook.
 * Whichever arrives first activates the plan; the other becomes a no-op (status guard + per-payment idempotency).
 */
import { db, one, rpc, getProfile, getPlan, notify } from './supabase.js';
import { rzp } from './razorpay.js';
import { sendEmail } from './email.js';
import * as T from './templates.js';
import { periodOf, PERIOD_DAYS } from './prices.js';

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

  const act = await rpc('activate_plan', { p_user: row.user_id, p_plan: row.plan_id, p_source: 'payment', p_payment: row.id });
  // activate_plan adds the plan's 30 days; a yearly order gets the rest of its 365 days here (once — not on a duplicate).
  const period = periodOf(row.plan_id, row.amount_paise, row.currency);
  if (period === 'yearly' && act.expires_at && !act.duplicate) {
    const extra = (PERIOD_DAYS.yearly - PERIOD_DAYS.monthly) * 86400000;
    const exp = new Date(new Date(act.expires_at).getTime() + extra).toISOString();
    await db(`profiles?id=eq.${row.user_id}`, { method: 'PATCH', body: { plan_expires_at: exp }, prefer: 'return=minimal' });
    await db(`subscriptions?id=eq.${act.subscription_id}`, { method: 'PATCH', body: { expires_at: exp }, prefer: 'return=minimal' });
    act.expires_at = exp;
  }

  const [profile, plan] = await Promise.all([getProfile(row.user_id), getPlan(row.plan_id)]);
  const name = profile?.full_name;
  await notify(row.user_id, 'payment', `Payment received — ${T.money(row.amount_paise, row.currency)}`, `Receipt ${receipt} for ${plan.name}.`);
  await notify(row.user_id, 'plan', act.renewal ? `${plan.name} renewed` : `${plan.name} activated`, act.expires_at ? `Valid until ${T.date(act.expires_at)}.` : 'Enjoy every feature.');
  await Promise.all([
    sendEmail({
      to: profile?.email,
      userId: row.user_id,
      kind: 'payment_receipt',
      template: T.paymentReceipt({ name, planName: plan.name, amountPaise: row.amount_paise, currency: row.currency, period, receiptNo: receipt, paymentId, orderId, paidAt: paid.paid_at, method: pay.method }),
    }),
    sendEmail({
      to: profile?.email,
      userId: row.user_id,
      kind: act.renewal ? 'plan_renewed' : 'plan_activated',
      template: T.planActivated({ name, planName: plan.name, expiresAt: act.expires_at, renewal: act.renewal }),
    }),
  ]);
  return { already: false, row: paid, activation: act };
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
