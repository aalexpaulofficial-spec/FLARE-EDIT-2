/**
 * LIONZ billing server — Razorpay orders, payment verification and coupon checks.
 * No dependencies (Node 18+). Run:  node server/billing-server.mjs
 *
 * Environment (put these in the server's environment, NEVER in the front end):
 *   RAZORPAY_KEY_ID       rzp_test_… / rzp_live_…
 *   RAZORPAY_KEY_SECRET   the matching secret
 *   ALLOWED_ORIGIN        e.g. https://lionz.example.com   (CORS; default *)
 *   PORT                  default 8787
 *
 * Front end (lionz-website/.env.local):
 *   VITE_RAZORPAY_KEY_ID=rzp_test_…        (key id only)
 *   VITE_BILLING_API=https://your-server/api   (or proxy /api to this server)
 *
 * Endpoints
 *   POST /api/razorpay/order   { plan }                                                → { orderId, amount, currency }
 *   POST /api/razorpay/verify  { plan, razorpay_order_id, razorpay_payment_id, razorpay_signature } → { ok, plan }
 *   POST /api/coupon           { plan, code }                                          → { ok, plan }
 *
 * Prices come from src/data/pricing.js so the server always charges what the site shows.
 * For production, persist verified payments (user / email ↔ plan) in your database and
 * issue the licence from there.
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { PLAN_USD, USD_INR } from '../src/data/pricing.js';

const { RAZORPAY_KEY_ID = '', RAZORPAY_KEY_SECRET = '', ALLOWED_ORIGIN = '*', PORT = 8787 } = process.env;

// 100%-off coupons, stored as SHA-256 of the upper-cased code. Valid for every plan.
const COUPONS = new Set(['3e58e7f0ac17c30295a5de39987c4ccc5b37dbba2e579dce09eb1bcf0a4f0616']); // rotated 2026-11-29 — the previous code is revoked

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const paise = (plan) => PLAN_USD[plan] * USD_INR * 100;

function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1e5) throw new Error('Body too large');
  }
  return JSON.parse(raw || '{}');
}

const routes = {
  async '/api/razorpay/order'({ plan }) {
    if (!PLAN_USD[plan]) return [400, { error: 'Unknown plan' }];
    if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) return [503, { error: 'Payments are not configured yet.' }];
    const r = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Basic ' + Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64'),
      },
      body: JSON.stringify({ amount: paise(plan), currency: 'INR', receipt: `lionz_${plan}_${Date.now()}`, notes: { plan } }),
    });
    const order = await r.json();
    if (!r.ok) return [502, { error: order?.error?.description || 'Could not create the order.' }];
    return [200, { orderId: order.id, amount: order.amount, currency: order.currency }];
  },

  async '/api/razorpay/verify'({ plan, razorpay_order_id, razorpay_payment_id, razorpay_signature }) {
    if (!PLAN_USD[plan] || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) return [400, { ok: false, error: 'Missing fields' }];
    const expected = crypto.createHmac('sha256', RAZORPAY_KEY_SECRET).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex');
    const ok = expected.length === razorpay_signature.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(razorpay_signature));
    // TODO: store { razorpay_payment_id, plan, customer } in your database here.
    return [ok ? 200 : 400, { ok, plan: ok ? plan : null }];
  },

  async '/api/coupon'({ plan, code }) {
    if (!PLAN_USD[plan]) return [400, { ok: false, error: 'Unknown plan' }];
    const ok = COUPONS.has(sha256(String(code || '').trim().toUpperCase()));
    return [ok ? 200 : 400, { ok, plan: ok ? plan : null }];
  },
};

http
  .createServer(async (req, res) => {
    if (req.method === 'OPTIONS') return send(res, 204, {});
    const route = routes[req.url.split('?')[0]];
    if (!route || req.method !== 'POST') return send(res, 404, { error: 'Not found' });
    try {
      const [status, body] = await route(await readJson(req));
      send(res, status, body);
    } catch (e) {
      send(res, 500, { error: e.message || 'Server error' });
    }
  })
  .listen(PORT, () => console.log(`FLARE EDIT billing server on :${PORT}`));
