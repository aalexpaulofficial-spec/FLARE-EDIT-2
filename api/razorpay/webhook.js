/**
 * POST /api/razorpay/webhook — Razorpay → durable server-side queue.
 * Razorpay Dashboard URL: https://flareedit.com/api/razorpay/webhook
 * Subscribe to payment.captured, payment.failed, order.paid, and refund.processed.
 * Verify the raw-body HMAC, then persist the full event before acknowledging it. The cron worker
 * performs payment/refund work outside the webhook's five-second response window.
 */
import { json } from '../_lib/http.js';
import { db } from '../_lib/supabase.js';
import { validWebhookSignature } from '../_lib/razorpay.js';
import { waitUntil } from '@vercel/functions';
import { processAcceptedRazorpayEvent } from '../_lib/razorpay-webhook-processor.js';

const MAX_BODY_BYTES = 512 * 1024;
const pack = (evt, attempt = 0) => `q:${attempt}:${Buffer.from(JSON.stringify(evt)).toString('base64url')}`;

export async function POST(request) {
  const raw = await request.text();
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) return json({ error: 'payload too large' }, 413);
  if (!validWebhookSignature(raw, request.headers.get('x-razorpay-signature'))) return json({ error: 'invalid signature' }, 400);

  let evt;
  try { evt = JSON.parse(raw); } catch { return json({ error: 'invalid body' }, 400); }
  const eventId = request.headers.get('x-razorpay-event-id');
  if (!eventId || eventId.length > 200 || !evt?.event) return json({ error: 'missing event id or name' }, 400);

  // `event` is already a text column in webhook_events. Store the signed payload in it so the
  // cron worker can recover events after a function restart without a schema migration.
  try {
    await db('webhook_events', {
      method: 'POST',
      body: { id: eventId, event: pack(evt) },
      prefer: 'return=minimal',
      signal: AbortSignal.timeout(3500),
    });
  } catch (e) {
    if (/\(409\)|duplicate/i.test(e.message)) return json({ ok: true, duplicate: true });
    console.error('[razorpay-webhook] durable accept failed', { eventId, event: evt.event, error: e.name || 'database error' });
    return json({ error: 'temporary acceptance failure' }, 503);
  }
  waitUntil(processAcceptedRazorpayEvent(eventId, evt).catch((e) => {
    // The durable q: record remains available for the scheduled recovery worker.
    console.error('[razorpay-webhook] background processing failed', { eventId, event: evt.event, error: e.name || 'processing error' });
  }));
  return json({ ok: true, accepted: true });
}
