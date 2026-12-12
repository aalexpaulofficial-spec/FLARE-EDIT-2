/**
 * Account helpers shared by the landing page, the account pages and the editor:
 * session, the user's effective plan (from Supabase), authenticated API calls and Razorpay checkout.
 */
import { supabase, authConfigured, verifiedSession, watchAuth } from './supabase.js';
import { apiBase, apiFetch, isDesktop, openExternal, WEB_ORIGIN } from './platform.js';

const API = apiBase((import.meta.env.VITE_BILLING_API || '/api').replace(/\/$/, ''));
/** The free plan's id is "free" (it was "lionz" before 2026-12-10; older rows and apps may still say lionz). */
export const normPlanId = (id) => (id === 'lionz' ? 'free' : id);
export const PLAN_TIER = { free: 1, lionz: 1, plus: 2, pro: 3, ultra: 4 };
export const PLAN_NAME = { free: 'FLARE EDIT', lionz: 'FLARE EDIT', plus: 'FLARE EDIT PLUS', pro: 'FLARE EDIT PRO', ultra: 'FLARE EDIT ULTRA' };

export { authConfigured, verifiedSession, watchAuth };

export async function getSession() {
  if (!authConfigured()) return null;
  const { data } = await supabase().auth.getSession();
  return data.session || null;
}

/** { id, full_name, email, plan_id, plan_name, tier, plan_expires_at, expired, … } or null. */
export async function getAccount() {
  const { data, error } = await supabase().rpc('get_my_account');
  if (error) throw new Error(error.message);
  if (data) {
    data.plan_id = normPlanId(data.plan_id);
    if (data.paid_plan_id) data.paid_plan_id = normPlanId(data.paid_plan_id);
  }
  // A plan just ran out: if it was coupon access that paused a paid plan, the server resumes that plan.
  if (data?.expired && data.paid_plan_id && data.paid_plan_id !== 'free') {
    const r = await api('/account/restore').catch(() => null);
    if (r?.restored) {
      const again = await supabase().rpc('get_my_account');
      if (!again.error && again.data) return { ...again.data, plan_id: normPlanId(again.data.plan_id), paid_plan_id: again.data.paid_plan_id && normPlanId(again.data.paid_plan_id) };
    }
  }
  return data;
}

/** Where to send someone who must sign in first, returning them to `next` afterwards. */
export function signInUrl(next = location.pathname + location.search, view = 'signin') {
  return `/account.html?view=${view}&next=${encodeURIComponent(next)}`;
}

/** POST to our API with the user's access token. */
export async function api(path, body) {
  const session = await getSession();
  if (!session) throw new Error('Please sign in to continue.');
  const r = await apiFetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body || {}),
  });
  const json = (r.headers.get('content-type') || '').includes('json') ? await r.json() : null;
  if (!r.ok || !json) throw new Error(json?.error || 'The server is not reachable right now. Please try again.');
  return json;
}

/** Rebuild the signed-in user's missing profile row (keeps a still-running paid plan). */
export const restoreProfile = (name) => api('/account/profile', name ? { name } : {});

/**
 * Does a Supabase Auth account use this email? → { exists, google, password, confirmed },
 * or null when the check can't run (then callers fall back to Supabase's own messages).
 */
export async function accountExists(email) {
  try {
    const r = await apiFetch(`${API}/account/exists`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

/** Send the one-time welcome email (server checks it's verified and not sent before). */
export const sendWelcome = () => api('/account/welcome').catch(() => null);

/** Claim FLARE EDIT PLUS free for the first year (once per account) → { freeYearUntil }. */
export const claimFreePlus = () => api('/account/welcome', { claim: 'plus' });

/** Redeem a coupon code (checked on the server; every code unlocks ULTRA, which includes PLUS and PRO). */
export const redeemCouponCode = (code) => api('/coupon', { code });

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

/**
 * Buy or renew a plan: server creates the order (price from the database), Razorpay Checkout takes
 * the payment, the server verifies the signature and activates the plan. Resolves to the verify result.
 */
export async function checkoutPlan(planId, period = 'm48', currency = 'USD', coupon = '') {
  period = ['m1', 'm10', 'm20', 'm48'].includes(period) ? period : period === 'yearly' ? 'm10' : 'm1';
  currency = String(currency).toUpperCase() === 'INR' ? 'INR' : 'USD';
  // Windows app: payments happen in the user's default browser on flareedit.com; the app picks the
  // new plan up from the account (it re-checks on focus and every minute).
  if (isDesktop()) {
    await openExternal(`${WEB_ORIGIN}/account.html?view=checkout&plan=${encodeURIComponent(planId)}&period=${period}&cur=${currency}`);
    throw Object.assign(new Error('Finish the payment in your browser — your plan unlocks here automatically once it’s paid.'), { external: true });
  }
  const order = await api('/razorpay/order', { plan: planId, period, currency, ...(coupon ? { coupon } : {}) });
  if (order.free) return order; // 100% discount code: activated on the server, nothing to pay
  await loadRazorpay();
  return new Promise((resolve, reject) => {
    // Razorpay keeps its window open after a failed attempt so the user can retry — remember the
    // failure and report it only if they close the window without paying.
    let failure = null;
    const rzp = new window.Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'FLAMESONE',
      description: `${order.plan.name} — ${order.quote?.months || 1} month${order.quote?.months === 1 ? '' : 's'}${order.quote?.bonusDays ? ' + 1 year free' : ''}${order.plan.renewal ? ' (renewal)' : ''}`,
      prefill: order.prefill,
      theme: { color: '#7b4dff' },
      handler: async (resp) => {
        try {
          resolve(await api('/razorpay/verify', resp));
        } catch (e) {
          reject(e);
        }
      },
      modal: { ondismiss: () => reject(failure || Object.assign(new Error('Payment cancelled.'), { cancelled: true })) },
    });
    rzp.on('payment.failed', (r) => {
      failure = new Error(`Payment failed: ${r?.error?.description || 'the payment did not go through'}. If money was debited, your bank reverses it automatically.`);
    });
    rzp.open();
  });
}

/** Newest announcement / new-feature notice the user hasn't read (marked read once shown). */
export async function latestUnreadAnnouncement() {
  try {
    const sb = supabase();
    const session = await getSession();
    if (!session) return null;
    const [{ data: notes }, { data: reads }] = await Promise.all([
      sb.from('notifications').select('id,title,body,kind,created_at').is('user_id', null).order('created_at', { ascending: false }).limit(5),
      sb.from('notification_reads').select('notification_id'),
    ]);
    const seen = new Set((reads || []).map((r) => r.notification_id));
    const n = (notes || []).find((x) => !seen.has(x.id));
    if (!n) return null;
    await sb.from('notification_reads').upsert({ user_id: session.user.id, notification_id: n.id }, { onConflict: 'user_id,notification_id', ignoreDuplicates: true });
    return n;
  } catch {
    return null;
  }
}

/**
 * Checkout summary from the server (prices, savings, GST, coupon check) — nothing is created or charged.
 * → { quote, plan, coupon: { ok, percentOff, error } | null, blocked: string | null }
 */
export const quoteCheckout = (plan, period, currency, coupon = '') => api('/razorpay/order', { plan, period, currency, quote: true, ...(coupon ? { coupon } : {}) });
