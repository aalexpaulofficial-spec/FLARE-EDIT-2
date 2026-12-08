import { db, one } from './supabase.js';
import { finalizePayment, markFailed } from './billing.js';

/** Idempotent business actions for verified Razorpay events. */
export async function processRazorpayEvent(evt) {
  const pay = evt.payload?.payment?.entity;
  if ((evt.event === 'payment.captured' || evt.event === 'order.paid') && pay?.order_id && pay?.id) {
    try { await finalizePayment(pay.order_id, pay.id); }
    catch (e) {
      if (/Unknown order/.test(e.message)) return; // Shared Razorpay account; event belongs to another product.
      throw e;
    }
    return;
  }
  if (evt.event === 'payment.failed' && pay?.order_id) {
    await markFailed(pay.order_id, pay.id, pay.error_description || pay.error_reason || 'Payment failed');
    return;
  }
  if (evt.event === 'refund.processed') {
    const refund = evt.payload?.refund?.entity;
    if (!refund?.payment_id) throw new Error('Refund event has no payment reference');
    const payment = await one(`payments?razorpay_payment_id=eq.${encodeURIComponent(refund.payment_id)}&select=id,status`);
    if (payment && payment.status !== 'refunded') {
      await db(`payments?id=eq.${encodeURIComponent(payment.id)}`, { method: 'PATCH', body: { status: 'refunded' }, prefer: 'return=minimal' });
    }
  }
}

/** Run from waitUntil after the webhook row has been durably queued. */
export async function processAcceptedRazorpayEvent(eventId, evt) {
  await processRazorpayEvent(evt);
  await db(`webhook_events?id=eq.${encodeURIComponent(eventId)}`, {
    method: 'PATCH', body: { event: `done:${evt.event}` }, prefer: 'return=minimal',
  });
}
