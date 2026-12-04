/**
 * POST /api/razorpay/order   { plan }   (Authorization: Bearer <Supabase access token>)
 * Creates a Razorpay order for the signed-in user. The amount comes from public.plans (₹249 / ₹499 / ₹999 for
 * PLUS / PRO / ULTRA) — anything the browser sends about price is ignored.
 */
import { preflight, handle, json, readJson, HttpError } from '../_lib/http.js';
import { requireUser, getPlan, getProfile, effectiveTier, db } from '../_lib/supabase.js';
import { rzp, keyId } from '../_lib/razorpay.js';

export const POST = handle(async (request) => {
  const user = await requireUser(request);
  if (!user.email_confirmed_at && !user.confirmed_at) throw new HttpError(403, 'Please verify your email address before purchasing a plan.');

  const { plan: planId } = await readJson(request);
  const plan = await getPlan(String(planId || ''));
  if (!plan) throw new HttpError(400, 'Choose a valid plan.');
  if (plan.price_paise <= 0) throw new HttpError(400, `${plan.name} is free — it is already included with your account.`);

  const profile = await getProfile(user.id);
  const tier = await effectiveTier(profile);
  if (plan.tier < tier) throw new HttpError(409, 'You already have a higher plan. It includes everything in this one.');

  const order = await rzp('/orders', {
    method: 'POST',
    body: {
      amount: plan.price_paise,
      currency: plan.currency,
      receipt: `fe_${user.id.slice(0, 8)}_${Date.now().toString(36)}`,
      notes: { user_id: user.id, plan_id: plan.id, product: 'FLARE EDIT' },
    },
  });

  await db('payments', {
    method: 'POST',
    body: { user_id: user.id, plan_id: plan.id, amount_paise: plan.price_paise, currency: plan.currency, status: 'created', razorpay_order_id: order.id },
    prefer: 'return=minimal',
  });

  return json({
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: keyId(), // the public key id only — the secret never leaves the server
    plan: { id: plan.id, name: plan.name, renewal: plan.tier === tier && !!profile?.plan_expires_at },
    prefill: { name: profile?.full_name || '', email: user.email || '' },
  });
});

// CORS preflight from the FLARE EDIT Windows app.
export const OPTIONS = preflight;
