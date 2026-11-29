/**
 * FLARE EDIT plans, licences, coupon redemption and Razorpay checkout.
 *
 * ── Configuration ────────────────────────────────────────────────────────────
 *   VITE_RAZORPAY_KEY_ID   Razorpay *key id* (public, rzp_test_… / rzp_live_…). Put it in
 *                          lionz-website/.env.local — never put the key SECRET in the front end.
 *   VITE_BILLING_API       Base URL of the billing server (default "/api"). See server/billing-server.mjs:
 *                            POST {api}/razorpay/order   { plan }                     → { orderId, amount, currency }
 *                            POST {api}/razorpay/verify  { plan, razorpay_* fields }   → { ok, plan }
 *                            POST {api}/coupon           { plan, code }               → { ok, plan }
 *   Prices / USD_INR       src/data/pricing.js (shared with the website).
 *
 * Until a billing server is deployed, coupons are checked in the browser against a SHA-256 hash
 * (the code itself is not shipped) and licences live in localStorage. A browser-only check can be
 * bypassed by a determined user — enforce licences server-side once the Razorpay server is live.
 */
import { setUI, toast } from './store.js';
import { USD_INR, PLAN_USD, fmtUSD, fmtINR } from '../data/pricing.js';

export { USD_INR, fmtUSD, fmtINR };

export const PLANS = [
  { id: 'lionz', tier: 1, usd: PLAN_USD.lionz, perks: ['Cut, trim, split & arrange', 'Titles, transitions & effects', '1080p export'] },
  { id: 'plus', tier: 2, usd: PLAN_USD.plus, perks: ['Everything in V1', 'Keyframes, masks & markers', 'Pro audio: fades, pitch & EQ'] },
  { id: 'pro', tier: 3, usd: PLAN_USD.pro, perks: ['Everything in V2', 'Colour grading & LUTs', '2K / 4K export'] },
  { id: 'ultra', tier: 4, usd: PLAN_USD.ultra, perks: ['Everything in V3', 'FLARE 1.0 (F1) prompt editing', 'AI captions, cut-outs & reframe'] },
].map((p) => ({ ...p, inr: p.usd * USD_INR }));

export const planById = (id) => PLANS.find((p) => p.id === id);
export const planByTier = (t) => PLANS.find((p) => p.tier === t);

const API = (import.meta.env.VITE_BILLING_API || '/api').replace(/\/$/, '');
const RZP_KEY = import.meta.env.VITE_RAZORPAY_KEY_ID || '';
export const paymentsReady = () => !!RZP_KEY;

/* ------------------------------------------------------------------ */
/* Licence                                                             */
/* ------------------------------------------------------------------ */
const KEY = 'lionz.license.v1';

/**
 * Coupon generation. Bump it whenever the access code is rotated: licences unlocked with an older
 * code (cv missing or lower) are revoked on the next check — those users are logged out of the plan.
 * cv 2 = current code (the previous, leaked code was revoked 2026-11-29).
 */
export const COUPON_EPOCH = 2;

export function getLicense() {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (l && l.via === 'coupon' && l.cv !== COUPON_EPOCH) {
      localStorage.removeItem(KEY); // revoked access code → logged out
      return null;
    }
    return l && planById(l.plan) ? l : null;
  } catch {
    return null;
  }
}
/** Highest tier this browser owns (0 = none). */
export const ownedTier = () => planById(getLicense()?.plan)?.tier || 0;

function grant(plan, via, ref) {
  const prev = getLicense();
  // A purchase never downgrades what you already own.
  const keep = prev && planById(prev.plan).tier > plan.tier ? prev : { plan: plan.id, via, ref: ref || null, at: new Date().toISOString(), ...(via === 'coupon' ? { cv: COUPON_EPOCH } : {}) };
  localStorage.setItem(KEY, JSON.stringify(keep));
  const owned = planById(keep.plan).tier;
  setUI({ owned, version: plan.id, modal: null });
  return keep;
}

/* ------------------------------------------------------------------ */
/* Coupon                                                              */
/* ------------------------------------------------------------------ */
// SHA-256 of the 100%-off coupon (normalised: trimmed, upper-case). Valid for every plan.
const COUPON_SHA256 = ['3e58e7f0ac17c30295a5de39987c4ccc5b37dbba2e579dce09eb1bcf0a4f0616'];

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Apply a coupon to a plan. Resolves to the licence, or throws with a readable message. */
export async function redeemCoupon(code, planId) {
  const plan = planById(planId);
  if (!plan) throw new Error('Choose a plan first.');
  const norm = String(code || '').trim().toUpperCase();
  if (!norm) throw new Error('Enter a coupon code.');
  let ok = false;
  try {
    // Prefer the server when one is deployed (keeps the check off the client).
    const r = await fetch(`${API}/coupon`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan: plan.id, code: norm }) });
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) ok = !!(await r.json()).ok;
    else throw new Error('no server');
  } catch {
    ok = COUPON_SHA256.includes(await sha256(norm));
  }
  if (!ok) throw new Error('That coupon code isn’t valid.');
  const lic = grant(plan, 'coupon');
  toast(`${planName(plan)} unlocked`, 'Coupon applied — 100% off. Every feature in this plan is ready to use.');
  return lic;
}

/* ------------------------------------------------------------------ */
/* Razorpay                                                            */
/* ------------------------------------------------------------------ */
let rzpScript;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve();
  rzpScript ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = resolve;
    s.onerror = () => {
      rzpScript = null;
      reject(new Error('Could not load Razorpay. Check your connection and try again.'));
    };
    document.head.appendChild(s);
  });
  return rzpScript;
}

async function post(path, body) {
  const r = await fetch(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
  if (!r.ok || !json) throw new Error(json?.error || 'The payment server is not reachable right now.');
  return json;
}

/** Normal payment flow: create an order on the server, open Razorpay Checkout, verify the signature on the server. */
export async function checkout(planId) {
  const plan = planById(planId);
  if (!plan) throw new Error('Choose a plan first.');
  if (!paymentsReady()) throw new Error('Online payments are being set up. Please check back soon.');
  const order = await post('/razorpay/order', { plan: plan.id });
  await loadRazorpay();
  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay({
      key: RZP_KEY,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency || 'INR',
      name: 'FLARE EDIT by FLAMESONE',
      description: `${planName(plan)} — ${fmtUSD(plan.usd)} · ${fmtINR(plan.inr)}`,
      theme: { color: '#8668e9' },
      handler: async (resp) => {
        try {
          const v = await post('/razorpay/verify', { plan: plan.id, ...resp });
          if (!v.ok) throw new Error('Payment could not be verified.');
          const lic = grant(plan, 'razorpay', resp.razorpay_payment_id);
          toast(`${planName(plan)} unlocked`, 'Payment received — thank you! Every feature in this plan is ready to use.');
          resolve(lic);
        } catch (e) {
          reject(e);
        }
      },
      modal: { ondismiss: () => reject(new Error('Payment cancelled.')) },
    });
    rzp.on('payment.failed', (r) => reject(new Error(r?.error?.description || 'Payment failed.')));
    rzp.open();
  });
}

const NAMES = { lionz: 'FLARE EDIT', plus: 'FLARE EDIT PLUS', pro: 'FLARE EDIT PRO', ultra: 'FLARE EDIT ULTRA' };
export const planName = (p) => NAMES[p.id] || p.id;
