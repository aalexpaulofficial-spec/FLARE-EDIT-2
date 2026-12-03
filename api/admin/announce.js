/**
 * POST /api/admin/announce — publish a new-feature / product-update announcement.
 *   Header: Authorization: Bearer <ADMIN_API_TOKEN>
 *   Body:   { "title": "…", "body": "…", "link": "/editor.html", "kind": "feature" | "announcement", "email": true }
 * Shows in every user's dashboard and editor; with "email": true it is also emailed to users who
 * have product-update emails switched on.
 */
import crypto from 'node:crypto';
import { handle, json, readJson, env, HttpError } from '../_lib/http.js';
import { db } from '../_lib/supabase.js';
import { sendEmail } from '../_lib/email.js';
import * as T from '../_lib/templates.js';

function authorized(request) {
  const got = Buffer.from((request.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  const want = Buffer.from(env('ADMIN_API_TOKEN'));
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

export const POST = handle(async (request) => {
  if (!authorized(request)) throw new HttpError(401, 'unauthorized');
  const { title, body = '', link = null, kind = 'announcement', email = false } = await readJson(request);
  if (!title || String(title).length > 140) throw new HttpError(400, 'A title (max 140 characters) is required.');
  if (!['announcement', 'feature'].includes(kind)) throw new HttpError(400, 'kind must be "announcement" or "feature".');

  await db('notifications', { method: 'POST', body: { user_id: null, kind, title, body, link }, prefer: 'return=minimal' });

  let sent = 0;
  if (email) {
    const users = await db('profiles?select=id,email,full_name&email_updates=is.true&email=not.is.null');
    for (const u of users) {
      const r = await sendEmail({ to: u.email, userId: u.id, kind: 'product_update', template: T.productUpdate({ name: u.full_name, title, body, link }) });
      if (r.status === 'sent') sent++;
    }
  }
  return json({ ok: true, emailed: sent });
});
