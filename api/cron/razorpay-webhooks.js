/**
 * GET /api/cron/razorpay-webhooks — retries durable Razorpay webhook events.
 * Vercel Cron is authorized with CRON_SECRET. Uses the existing webhook_events table.
 */
import { json, env } from '../_lib/http.js';
import { db } from '../_lib/supabase.js';
import { processRazorpayEvent } from '../_lib/razorpay-webhook-processor.js';

const RETRY_LIMIT = 8;
const STALE_MS = 5 * 60 * 1000;
const decode = (value) => {
  const [, attempts, payload] = value.split(':');
  return { attempts: Number(attempts) || 0, evt: JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) };
};
const encode = (state, attempts, evt) => `${state}:${attempts}:${Date.now()}:${Buffer.from(JSON.stringify(evt)).toString('base64url')}`;

export async function GET(request) {
  if (request.headers.get('authorization') !== `Bearer ${env('CRON_SECRET')}`) return json({ error: 'unauthorized' }, 401);
  const [queued, processing] = await Promise.all([
    db('webhook_events?select=id,event,received_at&event=like.q%25&order=received_at.asc&limit=100'),
    db('webhook_events?select=id,event,received_at&event=like.p%25&order=received_at.asc&limit=100'),
  ]);
  const candidates = [...queued, ...processing.filter((row) => staleProcessing(row.event))]
    .sort((a, b) => new Date(a.received_at) - new Date(b.received_at));
  let processed = 0;
  let retried = 0;
  for (const row of candidates.slice(0, 20)) {
    const prior = row.event.startsWith('q:') ? decode(row.event) : decodeStale(row.event);
    const claim = encode('p', prior.attempts, prior.evt);
    const claimed = await db(`webhook_events?id=eq.${encodeURIComponent(row.id)}&event=eq.${encodeURIComponent(row.event)}`, {
      method: 'PATCH', body: { event: claim }, prefer: 'return=representation',
    });
    if (!claimed?.length) continue; // Another cron invocation claimed it first.
    try {
      await processRazorpayEvent(prior.evt);
      await db(`webhook_events?id=eq.${encodeURIComponent(row.id)}`, { method: 'PATCH', body: { event: `done:${prior.evt.event}` }, prefer: 'return=minimal' });
      processed++;
    } catch (e) {
      const attempts = prior.attempts + 1;
      const next = attempts >= RETRY_LIMIT ? `dead:${prior.evt.event}` : encode('q', attempts, prior.evt);
      await db(`webhook_events?id=eq.${encodeURIComponent(row.id)}`, { method: 'PATCH', body: { event: next }, prefer: 'return=minimal' });
      console.error('[razorpay-webhook-worker] event processing failed', {
        eventId: row.id, event: prior.evt.event, attempts, error: e.name || 'processing error',
      });
      retried++;
    }
  }
  return json({ ok: true, processed, retried });
}

function staleProcessing(value) {
  if (!value?.startsWith('p:')) return false;
  const [, , started] = value.split(':');
  return Number(started) < Date.now() - STALE_MS;
}

function decodeStale(value) {
  const [, attempts, , payload] = value.split(':');
  return { attempts: Number(attempts) || 0, evt: JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) };
}

