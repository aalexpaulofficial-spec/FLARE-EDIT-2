/**
 * POST /api/razorpay/webhook — Razorpay → server notifications.
 * Configure in Razorpay Dashboard → Settings → Webhooks:
 *   URL     https://<your-domain>/api/razorpay/webhook
 *   Secret  the value of RAZORPAY_WEBHOOK_SECRET
 *   Events  payment.captured, payment.failed, order.paid
 * The raw body is HMAC-verified before anything else happens; each event id is processed once.
 */
import { json } from '../_lib/http.js';
import { db } from '../_lib/supabase.js';
import { validWebhookSignature } from '../_lib/razorpay.js';
import { finalizePayment, markFailed } from '../_lib/billing.js';

export async function POST(request) {
  const raw = await request.text();
  if (!validWebhookSignature(raw, request.headers.get('x-razorpay-signature'))) return json({ error: 'invalid signature' }, 400);

  let evt;
  try {
    evt = JSON.parse(raw);
  } catch {
    return json({ error: 'invalid body' }, 400);
  }

  const eventId = request.headers.get('x-razorpay-event-id');
  if (eventId) {
    try {
      await db('webhook_events', { method: 'POST', body: { id: eventId, event: evt.event }, prefer: 'return=minimal' });
    } catch (e) {
      if (/\(409\)|duplicate/i.test(e.message)) return json({ ok: true, duplicate: true });
      console.error('[webhook] event log', e.message);
    }
  }

  const pay = evt.payload?.payment?.entity;
  try {
    if ((evt.event === 'payment.captured' || evt.event === 'order.paid') && pay?.order_id) {
      await finalizePayment(pay.order_id, pay.id);
    } else if (evt.event === 'payment.failed' && pay?.order_id) {
      await markFailed(pay.order_id, pay.id, pay.error_description || pay.error_reason || 'Payment failed');
    }
  } catch (e) {
    console.error('[webhook]', evt.event, e.message);
    // Unknown orders (e.g. other products on the same Razorpay account) are acknowledged so Razorpay doesn't retry forever.
    if (/Unknown order/.test(e.message)) return json({ ok: true, ignored: true });
    if (eventId) await db(`webhook_events?id=eq.${encodeURIComponent(eventId)}`, { method: 'DELETE' }).catch(() => {});
    return json({ error: 'processing failed' }, 500); // Razorpay retries
  }
  return json({ ok: true });
}
