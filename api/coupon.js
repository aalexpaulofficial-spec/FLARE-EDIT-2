/**
 * POST /api/coupon  { plan, code }   (signed-in users only)
 * 100%-off access code. Only the SHA-256 of the current code is stored here; the revoked code
 * (rotated 2026-11-29) is not accepted. Rotate by replacing the hash (or set COUPON_SHA256 in env,
 * comma-separated, to override without a code change).
 */
import crypto from 'node:crypto';
import { preflight, handle, json, readJson, HttpError } from './_lib/http.js';
import { requireUser, getPlan, getProfile, effectiveTier, rpc, db, notify } from './_lib/supabase.js';
import { sendEmail } from './_lib/email.js';
import * as T from './_lib/templates.js';

const HASHES = () =>
  (process.env.COUPON_SHA256 || '3e58e7f0ac17c30295a5de39987c4ccc5b37dbba2e579dce09eb1bcf0a4f0616')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

export const POST = handle(async (request) => {
  const user = await requireUser(request);
  const { plan: planId, code } = await readJson(request);
  const norm = String(code || '').trim().toUpperCase();
  if (!norm) throw new HttpError(400, 'Enter a coupon code.');
  const hash = crypto.createHash('sha256').update(norm).digest('hex');
  if (!HASHES().includes(hash)) throw new HttpError(400, 'That coupon code isn’t valid.');

  const plan = await getPlan(String(planId || ''));
  if (!plan) throw new HttpError(400, 'Choose a plan first.');
  if (plan.price_paise <= 0) throw new HttpError(400, `${plan.name} is already free.`);
  const profile = await getProfile(user.id);
  if (plan.tier < (await effectiveTier(profile))) throw new HttpError(409, 'You already have a higher plan.');

  const act = await rpc('activate_plan', { p_user: user.id, p_plan: plan.id, p_source: 'coupon', p_payment: null });
  await db('coupon_redemptions', { method: 'POST', body: { user_id: user.id, plan_id: plan.id, code_hash: hash }, prefer: 'return=minimal' });
  await notify(user.id, 'plan', `${plan.name} unlocked`, `Coupon applied — valid until ${T.date(act.expires_at)}.`);
  await sendEmail({
    to: profile?.email || user.email,
    userId: user.id,
    kind: 'plan_activated',
    template: T.planActivated({ name: profile?.full_name, planName: plan.name, expiresAt: act.expires_at, renewal: act.renewal }),
  });
  return json({ ok: true, plan: plan.id, expiresAt: act.expires_at });
});

// CORS preflight from the FLARE EDIT Windows app.
export const OPTIONS = preflight;
