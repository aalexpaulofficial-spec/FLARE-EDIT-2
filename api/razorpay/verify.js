/**
 * POST /api/razorpay/verify  { razorpay_order_id, razorpay_payment_id, razorpay_signature }
 * Called by the browser after Razorpay Checkout succeeds. Verifies the HMAC signature, confirms the
 * payment with Razorpay's API, then activates the plan (see _lib/billing.js).
 */
import { preflight, handle, json, readJson, HttpError } from '../_lib/http.js';
import { requireUser, one } from '../_lib/supabase.js';
import { validPaymentSignature } from '../_lib/razorpay.js';
import { finalizePayment } from '../_lib/billing.js';

export const POST = handle(async (request) => {
  const user = await requireUser(request);
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = await readJson(request);
  if (!orderId || !paymentId || !signature) throw new HttpError(400, 'Missing payment details.');
  if (!validPaymentSignature(orderId, paymentId, signature)) throw new HttpError(400, 'Payment signature could not be verified.');

  const row = await one(`payments?razorpay_order_id=eq.${encodeURIComponent(orderId)}&select=user_id,plan_id`);
  if (!row || row.user_id !== user.id) throw new HttpError(404, 'Order not found for this account.');

  try {
    const r = await finalizePayment(orderId, paymentId);
    return json({ ok: true, plan: row.plan_id, receipt: r.row?.receipt_no || null, expiresAt: r.activation?.expires_at || null, renewal: !!r.activation?.renewal });
  } catch (e) {
    console.error('[verify]', e.message);
    throw new HttpError(402, 'We could not confirm this payment yet. If money was debited, your plan activates automatically within a few minutes.');
  }
});

// CORS preflight from the FLARE EDIT Windows app.
export const OPTIONS = preflight;
