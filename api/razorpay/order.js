/**
 * POST /api/razorpay/order   { plan, period: 'monthly' | 'yearly', currency: 'USD' | 'INR' }   (Authorization: Bearer <Supabase access token>)
 * Creates a Razorpay order for the signed-in user. The amount comes from _lib/prices.js for the chosen currency
 * (USD: PLUS $7.99 / $63.99, PRO $14.99 / $119.99, ULTRA $29.99 / $239.99; INR: ₹699 / ₹5,599, ₹1,299 / ₹10,499,
 * ₹2,599 / ₹20,999 a month / a year) — anything the browser sends about price is ignored.
 */
import { preflight, handle, json, readJson, HttpError } from '../_lib/http.js';
import { requireUser, getPlan, getProfile, effectiveTier, activePromotion, db } from '../_lib/supabase.js';
import { rzp, keyId } from '../_lib/razorpay.js';
import { PERIOD_DAYS, normPeriod, normCurrency, priceFor } from '../_lib/prices.js';

export const POST = handle(async (request) => {
  const user = await requireUser(request);
  if (!user.email_confirmed_at && !user.confirmed_at) throw new HttpError(403, 'Please verify your email address before purchasing a plan.');

  const { plan: planId, period: rawPeriod, currency: rawCurrency } = await readJson(request);
  const period = normPeriod(rawPeriod);
  const CURRENCY = normCurrency(rawCurrency);
  const plan = await getPlan(String(planId || ''));
  if (!plan) throw new HttpError(400, 'Choose a valid plan.');
  if (plan.price_paise <= 0) throw new HttpError(400, `${plan.name} is free — it is already included with your account.`);

  const profile = await getProfile(user.id);
  if (profile && profile.plan_id !== 'free' && profile.plan_id !== 'lionz' && !profile.plan_expires_at) throw new HttpError(409, 'Your account has permanent FLARE EDIT access — there is nothing to buy.');
  const tier = await effectiveTier(profile);
  const promo = await activePromotion();
  if (promo && plan.tier <= promo.tier) {
    const until = new Date(promo.ends_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
    throw new HttpError(409, `${plan.name} is free for everyone until ${until} — there is nothing to pay. Upgrade to a higher plan any time.`);
  }
  if (plan.tier < tier) throw new HttpError(409, 'You already have a higher plan. It includes everything in this one.');
  const amount = priceFor(plan.id, period, CURRENCY);
  if (!amount) throw new HttpError(400, 'This plan has no price set.');

  const order = await rzp('/orders', {
    method: 'POST',
    body: {
      amount,
      currency: CURRENCY,
      receipt: `fe_${user.id.slice(0, 8)}_${Date.now().toString(36)}`,
      notes: { user_id: user.id, plan_id: plan.id, period, product: 'FLARE EDIT' },
    },
  });

  await db('payments', {
    method: 'POST',
    body: { user_id: user.id, plan_id: plan.id, amount_paise: amount, currency: CURRENCY, status: 'created', razorpay_order_id: order.id },
    prefer: 'return=minimal',
  });

  return json({
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: keyId(), // the public key id only — the secret never leaves the server
    plan: { id: plan.id, name: plan.name, renewal: plan.tier === tier && !!profile?.plan_expires_at, period, days: PERIOD_DAYS[period] },
    prefill: { name: profile?.full_name || '', email: user.email || '' },
  });
});

// CORS preflight from the FLARE EDIT Windows app.
export const OPTIONS = preflight;
