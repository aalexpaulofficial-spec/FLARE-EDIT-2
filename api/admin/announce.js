/**
 * POST /api/admin/announce — publish a new-feature / product-update announcement.
 *   Header: Authorization: Bearer <ADMIN_API_TOKEN>
 *   Body:   { "title": "…", "body": "…", "link": "/editor.html", "kind": "feature" | "announcement", "email": true,
 *             "template": "desktop_app" | "enjoy_plus" (optional — Windows app download + Dark / Light theme email,
 *             or the "Enjoy PLUS" cinematic transitions & categories email, or "new_features" — noise cancellation,
 *             auto captions, blend modes & Ctrl/⌘ + K search) }
 *         "testTo": "someone@example.com" (optional — send this email to that one address only, as a test:
 *                   nothing is posted to dashboards and no one else is emailed; the reply says sent / failed)
 * Shows in every user's dashboard and editor; with "email": true it is also emailed to users who
 * have product-update emails switched on.
 */
import crypto from 'node:crypto';
import { handle, json, readJson, env, HttpError } from '../_lib/http.js';
import { db } from '../_lib/supabase.js';
import { sendEmail } from '../_lib/email.js';
import * as T from '../_lib/templates.js';
import { latestInstallerUrl } from '../_lib/desktop.js';

function authorized(request) {
  const got = Buffer.from((request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  const want = Buffer.from(env('ADMIN_API_TOKEN'));
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

export const POST = handle(async (request) => {
  if (!authorized(request)) throw new HttpError(401, 'unauthorized');
  const { title, body = '', link = null, kind = 'announcement', email = false, template = null, downloadUrl = null, testTo = null } = await readJson(request);
  if (template && !['desktop_app', 'enjoy_plus', 'edit_anywhere', 'new_features'].includes(template)) throw new HttpError(400, 'template must be "desktop_app", "enjoy_plus", "edit_anywhere" or "new_features".');
  if (!title || String(title).length > 140) throw new HttpError(400, 'A title (max 140 characters) is required.');
  if (!['announcement', 'feature'].includes(kind)) throw new HttpError(400, 'kind must be "announcement" or "feature".');

  const pick = (u, installer) => (template === 'edit_anywhere' ? T.editAnywhere({ name: u.full_name, downloadUrl: installer }) : template === 'desktop_app' ? T.desktopAppGuide({ name: u.full_name, downloadUrl: installer }) : template === 'enjoy_plus' ? T.enjoyPlus({ name: u.full_name }) : template === 'new_features' ? T.newFeatures({ name: u.full_name }) : T.productUpdate({ name: u.full_name, title, body, link }));

  // Test: one email to one address, nothing else.
  if (testTo) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(testTo))) throw new HttpError(400, 'testTo must be an email address.');
    const installer = template === 'desktop_app' || template === 'edit_anywhere' ? downloadUrl || (await latestInstallerUrl()) : null;
    const r = await sendEmail({ to: String(testTo), kind: 'test', template: pick({ full_name: '' }, installer) });
    return json({ ok: r.status === 'sent', test: true, status: r.status });
  }

  await db('notifications', { method: 'POST', body: { user_id: null, kind, title, body, link }, prefer: 'return=minimal' });

  let sent = 0;
  if (email) {
    const users = await db('profiles?select=id,email,full_name&email_updates=is.true&email=not.is.null');
    const installer = template === 'desktop_app' || template === 'edit_anywhere' ? downloadUrl || (await latestInstallerUrl()) : null;
    for (const u of users) {
      const r = await sendEmail({ to: u.email, userId: u.id, kind: 'product_update', template: pick(u, installer) });
      if (r.status === 'sent') sent++;
    }
  }
  return json({ ok: true, emailed: sent });
});
