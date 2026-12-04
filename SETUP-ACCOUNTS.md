# FLARE EDIT — accounts, payments & emails: setup

Everything in code is done. The steps below are the **manual settings** in Supabase, Google and Razorpay.
No secret values are written in this file; they are already stored in Vercel and in `flare-edit-website/.env.local` (git-ignored).

---

## 1. Supabase → run the SQL (required first)

1. Open **supabase.com → your project (`oceiogqooyhgubborjys`) → SQL Editor → New query**.
2. Paste the whole file **`supabase/schema.sql`** and click **Run**. It is safe to run again.

It creates:

| Table | Purpose |
|---|---|
| `plans` | FREE ($0), PLUS $7.99, PRO $14.99, ULTRA $29.99 (USD cents, 30 days). Yearly: $63.99 / $119.99 / $239.99 for 365 days. **The server charges the prices in `api/_lib/prices.js`.** |
| `profiles` | One per user (auto-created on sign-up, Free plan), current plan + expiry |
| `payments` | Every Razorpay order: amount, status, payment id, receipt no. |
| `subscriptions` | Every activation / renewal (payment, coupon) |
| `coupon_redemptions` | Access-code uses (hash only) |
| `notifications`, `notification_reads` | In-app notifications (user_id empty = announcement to everyone) |
| `email_log`, `webhook_events` | Server-only logs (no browser access) |

It also adds the row-level-security policies, the sign-up trigger, and the functions `get_my_account`, `activate_plan` and `expire_plans`.
`activate_plan` and `expire_plans` can only be called by the server.

Check: **Table Editor → plans** shows 4 rows (0, 300, 300, 300).

## 2. Supabase → Authentication settings

**Authentication → URL Configuration**
- Site URL: `https://flareedit.com`
- Redirect URLs, add each of these:
  - `https://flareedit.com/**`
  - `https://www.flareedit.com/**`
  - `https://flareedit.flamesone.com/**`
  - `https://*-aalexpaulofficial-specs-projects.vercel.app/**`
  - `http://localhost:5173/**`

**Authentication → Sign In / Providers → Email**
- Enable Email provider: **ON**
- Confirm email: **ON** (this turns on email verification)
- Minimum password length: **8**

**Authentication → Emails → SMTP Settings** (so verification and reset emails come from FLAMESONE via Gmail)
- Enable custom SMTP: **ON**
- Sender email: `flamesoneofficial@gmail.com`
- Sender name: `FLAMESONE`
- Host: `smtp.gmail.com`, Port: `465`
- Username: `flamesoneofficial@gmail.com`
- Password: the 16-character Google App Password
- After saving, raise **Authentication → Rate Limits → Emails sent per hour** (for example to 100). Gmail allows about 500 emails a day.

**Authentication → Emails → Templates**: paste the HTML from `supabase/email-templates/`.

| Template | Subject | File |
|---|---|---|
| Confirm signup | `Verify your email — FLARE EDIT` | `confirm-signup.html` |
| Reset password | `Reset your FLARE EDIT password` | `reset-password.html` |
| Change email address | `Confirm your new email — FLARE EDIT` | `change-email.html` |
| Magic link | `Your FLARE EDIT sign-in link` | `magic-link.html` |

## 3. Google sign-in ("Continue with Google")

1. Go to **console.cloud.google.com → APIs & Services**.
2. Set up the **OAuth consent screen**: app name `FLARE EDIT by FLAMESONE`, support email `flamesoneofficial@gmail.com`, authorised domain `flareedit.com`.
3. Go to **Credentials → Create credentials → OAuth client ID → Web application** and fill in:
   - Authorised JavaScript origins: `https://flareedit.com`, `http://localhost:5173`
   - Authorised redirect URI: `https://oceiogqooyhgubborjys.supabase.co/auth/v1/callback`
4. In **Supabase → Authentication → Sign In / Providers → Google**, enable it and paste the Client ID and Client Secret.

## 4. Razorpay dashboard

**Settings → Webhooks → Add new webhook**
- Webhook URL: `https://flareedit.com/api/razorpay/webhook`. Use this full path; the bare `https://flareedit.com/` will not work.
- Secret: the same webhook secret that is stored in Vercel (`RAZORPAY_WEBHOOK_SECRET`)
- Active events: `payment.captured`, `payment.failed`, `order.paid`

**Settings → Payment capture**: keep **Automatic** capture. The server also captures any authorised payment itself.

## 5. Vercel

Environment variables are already set on project **flamesone** (Production + Preview):

- Supabase: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- Razorpay: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
- Other: `VITE_BILLING_API`, `SITE_URL`, `CRON_SECRET`, `ADMIN_API_TOKEN`

Secrets are stored as *sensitive*, so they cannot be read back.

- A daily cron (`vercel.json`, 03:30 UTC = 09:00 IST) sends renewal reminders 3 days before expiry and moves expired plans back to Free with an email.
- **Deploy only after step 1.** Until the SQL exists, signed-in users can't load their plan.

## 6. Announcements / new-feature notifications

These show in every user's dashboard and as a toast in the editor. With `"email": true` they are also emailed to users who opted in.

```bash
curl -X POST https://flareedit.com/api/admin/announce \
  -H "Authorization: Bearer <ADMIN_API_TOKEN from flare-edit-website/.env.local>" \
  -H "Content-Type: application/json" \
  -d '{"title":"New: Smart reframe","body":"ULTRA now reframes clips to 9:16.","link":"/editor.html","kind":"feature","email":true}'
```

## Emails sent automatically (sender: FLAMESONE via Gmail)

| When | Email |
|---|---|
| Sign-up | Verification link (Supabase) |
| First verified sign-in | Welcome email with banner |
| Payment captured | Receipt, plus Plan activated / renewed |
| Payment failed | Payment failed |
| 3 days before expiry | Renewal reminder |
| Plan ended | Plan expired |
| Admin announcement | Product update |

## Local development

```bash
cd flare-edit-website
npm install
npm run dev
```

`npm run dev` also serves `../api` at `/api`, using `.env.local`.
