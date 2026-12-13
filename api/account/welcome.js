/**
 * POST /api/account/welcome — sends the official welcome email once per account, after the email
 * address is verified (called by the account page on the first verified sign-in).
 * It also reports whether the account can still claim FLARE EDIT PLUS free for its first year.
 *
 * POST { claim: 'plus' } — claims that free year (365 days of PLUS, once per account). The dashboard
 * shows a "Claim" card until the user clicks it. Kept in this function (Vercel plan: 12 functions max).
 */
import { preflight, handle, json, readJson, HttpError } from '../_lib/http.js';
import { latestInstallerUrl } from '../_lib/desktop.js';
import { requireUser, getProfile, db, rpc, notify, promotionFor } from '../_lib/supabase.js';
import { sendEmail } from '../_lib/email.js';
import * as T from '../_lib/templates.js';

const FREE_YEAR_DAYS = 365;
/** Launch offer closes at this moment (31 Dec 2026, 11:59:59 PM IST) — same as src/data/pricing.js › FREE_YEAR_OFFER_ENDS. */
const FREE_YEAR_OFFER_ENDS = Date.parse('2026-12-31T23:59:59+05:30');

/** Can this account still claim the free year? A Free account that never had a plan, not on the older promotion. */
async function canClaim(profile) {
  if (Date.now() > FREE_YEAR_OFFER_ENDS) return false; // the launch offer has ended
  if (!profile || !['free', 'lionz'].includes(profile.plan_id) || profile.plan_expires_at) return false;
  return !(await promotionFor(profile));
}

/**
 * PLUS free for the first year: a Free account that never had a plan gets PLUS for 365 days.
 * Accounts on the older free-PLUS promotion, or with any plan (even an expired one), are skipped,
 * so it can only happen once per account.
 */
async function grantFreeYear(profile) {
  if (!(await canClaim(profile))) return null;
  const act = await rpc('activate_plan', { p_user: profile.id, p_plan: 'plus', p_source: 'admin' });
  const exp = new Date(Date.now() + FREE_YEAR_DAYS * 864e5).toISOString();
  await db(`profiles?id=eq.${profile.id}`, { method: 'PATCH', body: { plan_expires_at: exp, ai_credits_until: new Date().toISOString() }, prefer: 'return=minimal' }); // the free year has no AI generation credits
  if (act?.subscription_id) await db(`subscriptions?id=eq.${act.subscription_id}`, { method: 'PATCH', body: { expires_at: exp }, prefer: 'return=minimal' });
  await notify(profile.id, 'plan', 'FLARE EDIT PLUS is free for your first year', `Every PLUS feature is unlocked until ${new Date(exp).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })}. Nothing is charged — ever, unless you choose to buy.`);
  return exp;
}

/**
 * After the welcome email: the "Enjoy PLUS" email (transitions, titles, effects, filters, split screens) and
 * "How to download the Windows app" email. Skipped when product-update emails are switched off.
 */
async function sendOnboarding(profile, to) {
  if (profile.email_updates === false) return;
  await sendEmail({ to, userId: profile.id, kind: 'product_update', template: T.enjoyPlus({ name: profile.full_name }) });
  const installer = await latestInstallerUrl();
  await sendEmail({ to, userId: profile.id, kind: 'product_update', template: T.desktopAppGuide({ name: profile.full_name, downloadUrl: installer }) });
  await sendEmail({ to, userId: profile.id, kind: 'product_update', template: T.editAnywhere({ name: profile.full_name, downloadUrl: installer }) });
}

export const POST = handle(async (request) => {
  const user = await requireUser(request);
  if (!user.email_confirmed_at && !user.confirmed_at) return json({ ok: false, reason: 'unverified' });
  const body = await readJson(request).catch(() => ({}));
  const profile = await getProfile(user.id);

  if (body?.claim === 'plus') {
    const freeYearUntil = await grantFreeYear(profile);
    if (!freeYearUntil) throw new HttpError(409, 'This account has already used its free year of PLUS, or already has a plan.');
    await sendEmail({ to: profile.email || user.email, userId: user.id, kind: 'plan_activated', template: T.planActivated({ name: profile.full_name, planId: 'plus', planName: 'FLARE EDIT PLUS', expiresAt: freeYearUntil, kind: 'claim' }) }).catch((e) => console.error('[free year email]', e.message));
    return json({ ok: true, claimed: true, freeYearUntil });
  }

  const freeYearOffer = await canClaim(profile).catch(() => false);
  if (!profile || profile.welcome_email_sent_at) return json({ ok: true, already: true, freeYearOffer });

  // Claim first so two tabs can't both send it.
  const claimed = await db(`profiles?id=eq.${user.id}&welcome_email_sent_at=is.null`, {
    method: 'PATCH',
    body: { welcome_email_sent_at: new Date().toISOString() },
    prefer: 'return=representation',
  });
  if (!claimed?.length) return json({ ok: true, already: true, freeYearOffer });

  await notify(user.id, 'account', 'Welcome to FLARE EDIT', freeYearOffer ? 'Your account is ready — claim FLARE EDIT PLUS free for your first year from your dashboard.' : 'Your account is ready. Upgrade any time from ₹99 / $1.49 a month.', freeYearOffer ? '/account.html?view=dashboard' : '/editor.html');
  const r = await sendEmail({ to: profile.email || user.email, userId: user.id, kind: 'welcome', template: T.welcome({ name: profile.full_name, freeYearOffer }) });
  await sendOnboarding(profile, profile.email || user.email).catch((e) => console.error('[onboarding emails]', e.message));
  return json({ ok: true, email: r.status, freeYearOffer });
});

// CORS preflight from the FLARE EDIT Windows app.
export const OPTIONS = preflight;
