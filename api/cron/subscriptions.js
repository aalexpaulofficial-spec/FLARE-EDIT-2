/**
 * GET /api/cron/subscriptions — daily (see vercel.json "crons").
 *  1. Renewal reminders for paid plans expiring within 3 days (once per expiry date).
 *  2. Expires finished plans (back to Free) and emails the user. When the plan that ended was
 *     coupon access that had paused a paid plan, the paid plan's remaining time is restored instead.
 *  3. Promotions (Supabase › promotions): notices 30, 7 and 1 day before a promotion ends, only to the
 *     accounts that have it and will lose the promoted plan (emails at 30 and 7 days).
 * Vercel Cron sends "Authorization: Bearer <CRON_SECRET>".
 */
import { json, env } from '../_lib/http.js';
import { db, rpc } from '../_lib/supabase.js';
import { sendEmail } from '../_lib/email.js';
import * as T from '../_lib/templates.js';
import { restoreAfterCoupon } from '../_lib/coupons.js';

export async function GET(request) {
  if (request.headers.get('authorization') !== `Bearer ${env('CRON_SECRET')}`) return json({ error: 'unauthorized' }, 401);

  const plans = Object.fromEntries((await db('plans?select=id,name')).map((p) => [p.id, p.name]));
  const now = new Date();
  const soon = new Date(now.getTime() + 3 * 864e5);

  // 1. Reminders
  const due = await db(
    `profiles?select=id,email,full_name,plan_id,plan_expires_at,renewal_reminder_for&plan_expires_at=gt.${now.toISOString()}&plan_expires_at=lte.${soon.toISOString()}`,
  );
  let reminded = 0;
  for (const p of due) {
    if (p.renewal_reminder_for && new Date(p.renewal_reminder_for).getTime() === new Date(p.plan_expires_at).getTime()) continue;
    await db(`profiles?id=eq.${p.id}`, { method: 'PATCH', body: { renewal_reminder_for: p.plan_expires_at }, prefer: 'return=minimal' });
    await db('notifications', {
      method: 'POST',
      body: { user_id: p.id, kind: 'plan', title: 'Your plan expires soon', body: `${plans[p.plan_id]} ends on ${T.date(p.plan_expires_at)}. Renew to keep every feature.`, link: '/account.html?view=dashboard' },
      prefer: 'return=minimal',
    });
    await sendEmail({ to: p.email, userId: p.id, kind: 'renewal_reminder', template: T.renewalReminder({ name: p.full_name, planName: plans[p.plan_id], expiresAt: p.plan_expires_at }) });
    reminded++;
  }

  // 2. Expiry
  const expired = (await rpc('expire_plans')) || [];
  let restored = 0;
  for (const r of expired) {
    const back = await restoreAfterCoupon(r.o_user_id).catch((e) => (console.error('[restore]', e.message), null));
    if (back) {
      restored++;
      await db('notifications', {
        method: 'POST',
        body: { user_id: r.o_user_id, kind: 'plan', title: `${plans[back.plan_id]} is back`, body: `Your coupon access ended, so your paid plan resumed — valid until ${T.date(back.expires_at)}.`, link: '/account.html?view=dashboard' },
        prefer: 'return=minimal',
      });
      continue;
    }
    await sendEmail({ to: r.o_email, userId: r.o_user_id, kind: 'plan_expired', template: T.planExpired({ name: r.o_full_name, planName: plans[r.o_plan_id] || 'Your plan' }) });
  }

  const promo = await promotionNotices(now).catch((e) => (console.error('[promotions]', e.message), { error: e.message }));
  return json({ ok: true, reminded, expired: expired.length, restored, promo });
}

/**
 * Notices before a promotion ends, to the accounts that actually have it (created before the
 * promotion's eligible_before, and without a paid plan that outlasts it): 30 days, 7 days and 1 day
 * before — each step sent once (promotions.notified_30d_at / notified_7d_at / notified_1d_at).
 * Emails at 30 and 7 days, a dashboard notice at every step. Nobody is ever charged.
 */
async function promotionNotices(now) {
  let promos;
  const base = `promotions?active=is.true&ends_at=gt.${now.toISOString()}&select=id,plan_id,title,ends_at,notified_7d_at,notified_1d_at`;
  try {
    promos = await db(base + ',notified_30d_at,eligible_before').catch(() => db(base));
  } catch (e) {
    if (/\(404\)|PGRST205|Could not find the table/.test(e.message)) return { skipped: 'no promotions table' };
    throw e;
  }
  const out = [];
  for (const pr of promos) {
    const daysLeft = (new Date(pr.ends_at) - now) / 864e5;
    const has30 = 'notified_30d_at' in pr;
    const step =
      daysLeft <= 1 && !pr.notified_1d_at ? '1d' : daysLeft <= 7 && !pr.notified_7d_at ? '7d' : has30 && daysLeft <= 30 && !pr.notified_30d_at ? '30d' : null;
    if (!step) continue;
    // Mark first (and any skipped earlier step), so a retried run never sends twice.
    const mark = { [`notified_${step}_at`]: now.toISOString() };
    if (step === '1d' && !pr.notified_7d_at) mark.notified_7d_at = now.toISOString();
    if (step !== '30d' && has30 && !pr.notified_30d_at) mark.notified_30d_at = now.toISOString();
    await db(`promotions?id=eq.${encodeURIComponent(pr.id)}`, { method: 'PATCH', body: mark, prefer: 'return=minimal' });

    const plansRows = await db('plans?select=id,name,tier');
    const tiers = Object.fromEntries(plansRows.map((x) => [x.id, x.tier]));
    const planName = plansRows.find((x) => x.id === pr.plan_id)?.name || 'Your plan';
    const promoTier = tiers[pr.plan_id] || 0;
    const people = await db('profiles?select=id,email,full_name,plan_id,plan_expires_at,created_at');
    const when = step === '1d' ? 'tomorrow' : `on ${T.date(pr.ends_at)}`;
    let notified = 0;
    let emailed = 0;
    for (const u of people) {
      const eligible = !pr.eligible_before || (u.created_at && new Date(u.created_at) < new Date(pr.eligible_before));
      const keeps = (tiers[u.plan_id] || 0) >= promoTier && (!u.plan_expires_at || new Date(u.plan_expires_at) > new Date(pr.ends_at));
      if (!eligible || keeps) continue;
      await db('notifications', {
        method: 'POST',
        body: { user_id: u.id, kind: 'plan', title: `${planName} free access ends ${when}`, body: `${pr.title} ends ${when}. After that your account moves to FLARE EDIT FREE — nothing is charged. Keep every ${planName} feature with a 1, 10, 20 or 48-month plan; your projects stay as they are.`, link: '/account.html?view=dashboard#subscription' },
        prefer: 'return=minimal',
      });
      notified++;
      if (step !== '1d' && u.email) {
        await sendEmail({ to: u.email, userId: u.id, kind: 'promo_ending', template: T.promoEnding({ name: u.full_name, planName, title: pr.title, endsAt: pr.ends_at }) });
        emailed++;
      }
    }
    out.push({ id: pr.id, step, notified, emailed });
  }
  return out;
}
