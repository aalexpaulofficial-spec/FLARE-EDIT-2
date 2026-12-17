/**
 * FLARE EDIT plans inside the editor. Plans belong to the user's account (Supabase); purchases and
 * access codes go through the server (/api/*), which enforces the price and activates the plan.
 *   FLARE EDIT        Free (always included)
 *   PLUS · PRO · ULTRA for 1, 10, 20 or 48 months, bought on the checkout page — renewing adds the time
 * Nothing here can grant a plan on its own — the editor only reflects what the account owns.
 */
import { setUI, getUI, toast } from './store.js';
import { PLAN_USD, PLAN_DAYS, PLAN_PRICES, PERIOD_DAYS, fmtUSD, checkoutUrl } from '../data/pricing.js';
import { getAccount, redeemCouponCode, PLAN_NAME } from '../lib/account.js';
import { isDesktop, openExternal, WEB_ORIGIN } from '../lib/platform.js';
import { setAccess } from '../lib/access.js';

export { fmtUSD, PLAN_DAYS, PLAN_PRICES, PERIOD_DAYS };

export const PLANS = [
  { id: 'free', tier: 1, perks: ['Cut, trim, split & arrange', 'Titles, transitions & effects', 'Auto captions, noise cancellation & basic blend modes', 'Voice changer, auto-ducking & freeze frame', 'Screen + webcam recorder & teleprompter', '1080p export'] },
  { id: 'plus', tier: 2, perks: ['Everything in V1', 'Keyframes, masks & markers', 'Auto-cut silences, beat sync & stabilization', 'Brand kit & template library', 'Pro audio: fades, pitch & EQ'] },
  { id: 'pro', tier: 3, perks: ['Everything in V2', 'Colour grading & LUTs', '2K export'] },
  { id: 'ultra', tier: 4, perks: ['Everything in V3', '4K, 8K & 10K export', 'FLARE AI tools & prompt editing', 'AI captions, cut-outs & reframe'] },
].map((p) => ({ ...p, usd: PLAN_USD[p.id] }));

export const planById = (id) => PLANS.find((p) => p.id === (id === 'lionz' ? 'free' : id));
export const planByTier = (t) => PLANS.find((p) => p.tier === t);
export const planName = (p) => PLAN_NAME[p.id] || p.id;
export const paymentsReady = () => true;

/** Re-read the account and update the editor (owned tier, and drop to an owned edition if a plan ended). */
export async function refreshAccess() {
  const account = await getAccount();
  const { tier } = setAccess(account);
  const ui = getUI();
  const patch = {};
  if (tier !== ui.owned) patch.owned = tier;
  const current = planById(ui.version)?.tier || 1;
  if (current > tier) patch.version = planByTier(tier)?.id || 'free';
  if (Object.keys(patch).length) setUI(patch);
  return account;
}

async function afterUnlock(plan, how) {
  await refreshAccess();
  setUI({ version: plan.id, modal: null });
  toast(`${planName(plan)} unlocked`, how);
}

/** Apply an access code to a plan (checked on the server). */
export async function redeemCoupon(code) {
  if (!String(code || '').trim()) throw new Error('Enter a coupon code.');
  const r = await redeemCouponCode(String(code).trim());
  const plan = planById(r.plan || 'ultra');
  await afterUnlock(
    plan,
    r.expiresAt
      ? `Coupon applied — PLUS, PRO and ULTRA unlocked until ${new Date(r.expiresAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}.`
      : 'Coupon applied — PLUS, PRO and ULTRA unlocked with no expiry.',
  );
  return r;
}

/**
 * Buy or renew: opens the checkout page (duration, coupon, order summary, Razorpay) in a new browser
 * tab — the Windows app opens it in the default browser. The editor picks the new plan up from the
 * account as soon as this window is focused again.
 */
export async function checkout(planId, period = 'm48', currency = 'USD') {
  const plan = planById(planId);
  if (!plan) throw new Error('Choose a plan first.');
  if (!plan.usd) throw new Error(`${planName(plan)} is free and already included.`);
  const path = checkoutUrl(plan.id, period, currency);
  if (isDesktop()) await openExternal(WEB_ORIGIN + path);
  else window.open(path, '_blank', 'noopener');
  const back = () => {
    window.removeEventListener('focus', back);
    refreshAccess().catch(() => {});
  };
  window.addEventListener('focus', back);
  toast('Checkout opened', 'Finish the payment there — your plan unlocks here automatically once it’s paid.');
  return null;
}
