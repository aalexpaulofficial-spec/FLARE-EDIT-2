/**
 * POST /api/account/restore — called by the site/app when the account's plan has just run out.
 * If the plan that ended was timed coupon access that had paused a paid plan, the paid plan's
 * remaining time is restored right away (the daily cron does the same for everyone else).
 */
import { preflight, handle, json } from '../_lib/http.js';
import { requireUser } from '../_lib/supabase.js';
import { restoreAfterCoupon } from '../_lib/coupons.js';

export const POST = handle(async (request) => {
  const user = await requireUser(request);
  const back = await restoreAfterCoupon(user.id);
  return json({ ok: true, restored: !!back, plan: back?.plan_id || null, expiresAt: back?.expires_at || null });
});

export const OPTIONS = preflight;
