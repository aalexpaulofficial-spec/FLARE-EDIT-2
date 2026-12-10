/**
 * POST /api/account/welcome — sends the official welcome email once per account, after the email
 * address is verified (called by the account page on the first verified sign-in).
 * Every new account also gets FLARE EDIT PLUS free for its first year (365 days), once.
 */
import { preflight, handle, json } from '../_lib/http.js';
import { requireUser, getProfile, db, rpc, notify, promotionFor } from '../_lib/supabase.js';
import { sendEmail } from '../_lib/email.js';
import * as T from '../_lib/templates.js';

const FREE_YEAR_DAYS = 365;

/**
 * PLUS free for the first year: a Free account that never had a plan gets PLUS for 365 days.
 * Accounts on the older free-PLUS promotion, or with any plan (even an expired one), are skipped,
 * so it can only happen once per account.
 */
async function grantFreeYear(profile) {
  if (!profile || !['free', 'lionz'].includes(profile.plan_id) || profile.plan_expires_at) return null;
  if (await promotionFor(profile)) return null; // already PLUS free until 7 Dec 2027
  const act = await rpc('activate_plan', { p_user: profile.id, p_plan: 'plus', p_source: 'admin' });
  const exp = new Date(Date.now() + FREE_YEAR_DAYS * 864e5).toISOString();
  await db(`profiles?id=eq.${profile.id}`, { method: 'PATCH', body: { plan_expires_at: exp, ai_credits_until: new Date().toISOString() }, prefer: 'return=minimal' }); // the free year has no AI generation credits
  if (act?.subscription_id) await db(`subscriptions?id=eq.${act.subscription_id}`, { method: 'PATCH', body: { expires_at: exp }, prefer: 'return=minimal' });
  await notify(profile.id, 'plan', 'FLARE EDIT PLUS is free for your first year', `Every PLUS feature is unlocked until ${new Date(exp).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })}. Nothing is charged — ever, unless you choose to buy.`);
  return exp;
}

export const POST = handle(async (request) => {
  const user = await requireUser(request);
  if (!user.email_confirmed_at && !user.confirmed_at) return json({ ok: false, reason: 'unverified' });
  const profile = await getProfile(user.id);
  let freeYearUntil = null;
  try {
    freeYearUntil = await grantFreeYear(profile);
  } catch (e) {
    console.error('[free year]', e.message);
  }
  if (!profile || profile.welcome_email_sent_at) return json({ ok: true, already: true, freeYearUntil });

  // Claim first so two tabs can't both send it.
  const claimed = await db(`profiles?id=eq.${user.id}&welcome_email_sent_at=is.null`, {
    method: 'PATCH',
    body: { welcome_email_sent_at: new Date().toISOString() },
    prefer: 'return=representation',
  });
  if (!claimed?.length) return json({ ok: true, already: true });

  await notify(user.id, 'account', 'Welcome to FLARE EDIT', freeYearUntil ? 'Your account is ready — FLARE EDIT PLUS is free for your first year.' : 'Your account is ready. Upgrade any time from ₹99 / $1.49 a month.', '/editor.html');
  const r = await sendEmail({ to: profile.email || user.email, userId: user.id, kind: 'welcome', template: T.welcome({ name: profile.full_name, freeYearUntil }) });
  return json({ ok: true, email: r.status, freeYearUntil });
});

// CORS preflight from the FLARE EDIT Windows app.
export const OPTIONS = preflight;
