/**
 * POST /api/account/profile { name? } — restore the signed-in user's profile row when it is missing
 * (for example deleted in the Supabase dashboard while the Auth account still exists).
 *
 * The user is verified with Supabase Auth from their access token; the row is written with the
 * service-role key (browsers can't insert profiles). The person is NOT treated as a new user:
 * - a paid plan that is still running is restored from their subscription history
 *   (subscriptions belong to the Auth user, so they survive a deleted profile row);
 * - the one-time welcome email is not sent again.
 */
import { preflight, handle, json, HttpError } from '../_lib/http.js';
import { requireUser, getProfile, db, one } from '../_lib/supabase.js';

export const POST = handle(async (request) => {
  const user = await requireUser(request);
  let body = {};
  try {
    body = (await request.json()) || {};
  } catch {
    body = {};
  }
  if (await getProfile(user.id)) return json({ ok: true, restored: false });

  const meta = user.user_metadata || {};
  const typed = String(body.name || '').trim().replace(/\s+/g, ' ');
  if (typed && (typed.length < 2 || typed.length > 80)) throw new HttpError(400, 'Enter a name between 2 and 80 characters.');
  const fullName = typed || meta.full_name || meta.name || String(user.email || '').split('@')[0];
  const now = new Date().toISOString();

  const sub = await one(
    `subscriptions?user_id=eq.${user.id}&status=eq.active&or=(expires_at.is.null,expires_at.gt.${encodeURIComponent(now)})&order=created_at.desc&limit=1&select=plan_id,starts_at,expires_at`,
  );

  await db('profiles?on_conflict=id', {
    method: 'POST',
    prefer: 'resolution=ignore-duplicates,return=minimal',
    body: {
      id: user.id,
      full_name: fullName,
      email: user.email,
      avatar_url: meta.avatar_url || null,
      ...(sub?.plan_id ? { plan_id: sub.plan_id } : {}), // no paid plan → the column's default (the free plan)
      plan_started_at: sub?.starts_at || now,
      plan_expires_at: sub?.expires_at || null,
      welcome_email_sent_at: now,
    },
  });

  const profile = await getProfile(user.id);
  if (!profile) throw new Error('Profile restore did not persist');
  return json({ ok: true, restored: true, plan: profile.plan_id, keptPaidPlan: !!sub });
});

// CORS preflight from the FLARE EDIT Windows app.
export const OPTIONS = preflight;
