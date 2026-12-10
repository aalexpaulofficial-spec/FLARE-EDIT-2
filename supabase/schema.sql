-- =====================================================================================
--  FLARE EDIT by FLAMESONE — Supabase database schema
--  Accounts, plans, Razorpay payments, subscriptions, coupons, notifications, email log.
--
--  HOW TO RUN: Supabase dashboard → SQL Editor → New query → paste this whole file → Run.
--  Safe to run more than once (everything is "if not exists" / "create or replace" / upsert).
--
--  Prices are enforced on the server (api/_lib/prices.js), never taken from the browser.
--    lionz (FLARE EDIT)        FREE  (₹0)   never expires
--    plus  (FLARE EDIT PLUS)   $7.99 / 30 days  ·  $63.99 / 365 days
--    pro   (FLARE EDIT PRO)    $14.99 / 30 days ·  $119.99 / 365 days
--    ultra (FLARE EDIT ULTRA)  $29.99 / 30 days ·  $239.99 / 365 days
--    The charged amount comes from api/_lib/prices.js (USD cents); price_paise below holds the
--    monthly price in cents for display. Yearly orders get 365 days (api/_lib/billing.js).
-- =====================================================================================

create extension if not exists pgcrypto;

-- -------------------------------------------------------------------------------------
-- 1. Plans
-- -------------------------------------------------------------------------------------
create table if not exists public.plans (
  id             text primary key,
  name           text        not null,
  tier           smallint    not null unique check (tier between 1 and 4),
  price_paise    integer     not null check (price_paise >= 0),
  currency       text        not null default 'INR',
  validity_days  integer     check (validity_days is null or validity_days > 0), -- null = never expires
  is_active      boolean     not null default true,
  created_at     timestamptz not null default now(),
  landing_name   text        -- as on the landing page: FREE / PLUS / PRO / ULTRA
);
alter table public.plans add column if not exists landing_name text;

-- id is the internal code (lionz = FREE) — never change it; admins read name / landing_name.
insert into public.plans (id, name, landing_name, tier, price_paise, currency, validity_days) values
  ('lionz', 'FLARE EDIT FREE',  'FREE',  1,  0,    'USD', null),
  ('plus',  'FLARE EDIT PLUS',  'PLUS',  2,  799,  'USD', 30),
  ('pro',   'FLARE EDIT PRO',   'PRO',   3,  1499, 'USD', 30),
  ('ultra', 'FLARE EDIT ULTRA', 'ULTRA', 4,  2999, 'USD', 30)
on conflict (id) do update set
  name = excluded.name, landing_name = excluded.landing_name, tier = excluded.tier, price_paise = excluded.price_paise,
  currency = excluded.currency, validity_days = excluded.validity_days, is_active = true;

-- -------------------------------------------------------------------------------------
-- 2. Profiles (one per auth user; created automatically on sign-up)
-- -------------------------------------------------------------------------------------
create table if not exists public.profiles (
  id                     uuid primary key references auth.users (id) on delete cascade,
  full_name              text,
  email                  text,
  avatar_url             text,
  plan_id                text        not null default 'lionz' references public.plans (id),
  plan_started_at        timestamptz,
  plan_expires_at        timestamptz,             -- null = never expires (Free plan)
  renewal_reminder_for   timestamptz,             -- expiry date we already sent a renewal reminder for
  welcome_email_sent_at  timestamptz,
  email_updates          boolean     not null default true, -- product-update emails opt-in
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index if not exists profiles_plan_expires_idx on public.profiles (plan_expires_at) where plan_expires_at is not null;

-- -------------------------------------------------------------------------------------
-- 3. Payments (one row per Razorpay order)
-- -------------------------------------------------------------------------------------
create table if not exists public.payments (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid        not null references auth.users (id) on delete cascade,
  plan_id              text        not null references public.plans (id),
  amount_paise         integer     not null check (amount_paise >= 0),
  currency             text        not null default 'INR',
  status               text        not null default 'created' check (status in ('created', 'paid', 'failed', 'refunded')),
  razorpay_order_id    text        not null unique,
  razorpay_payment_id  text        unique,
  method               text,
  failure_reason       text,
  receipt_no           text        unique,
  created_at           timestamptz not null default now(),
  paid_at              timestamptz,
  updated_at           timestamptz not null default now()
);
create index if not exists payments_user_idx on public.payments (user_id, created_at desc);

-- -------------------------------------------------------------------------------------
-- 4. Subscriptions (history of every plan activation / renewal)
-- -------------------------------------------------------------------------------------
create table if not exists public.subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid        not null references auth.users (id) on delete cascade,
  plan_id     text        not null references public.plans (id),
  source      text        not null check (source in ('payment', 'coupon', 'admin')),
  payment_id  uuid        unique references public.payments (id) on delete set null,
  renewal     boolean     not null default false,
  starts_at   timestamptz not null default now(),
  expires_at  timestamptz,
  status      text        not null default 'active' check (status in ('active', 'expired', 'superseded')),
  created_at  timestamptz not null default now()
);
create index if not exists subscriptions_user_idx on public.subscriptions (user_id, created_at desc);

-- -------------------------------------------------------------------------------------
-- 5. Coupon redemptions (the code itself is never stored — only its SHA-256)
-- -------------------------------------------------------------------------------------
create table if not exists public.coupon_redemptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid        not null references auth.users (id) on delete cascade,
  plan_id     text        not null references public.plans (id),
  code_hash   text        not null,
  created_at  timestamptz not null default now()
);
create index if not exists coupon_redemptions_user_idx on public.coupon_redemptions (user_id);
-- Coupons (code, months, limit — editable in the dashboard): see supabase/migrations/2026-12-06-coupon-limits.sql

-- -------------------------------------------------------------------------------------
-- 6. In-app notifications  (user_id null = announcement for everyone)
-- -------------------------------------------------------------------------------------
create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid        references auth.users (id) on delete cascade,
  kind        text        not null default 'announcement' check (kind in ('announcement', 'feature', 'payment', 'plan', 'account')),
  title       text        not null,
  body        text,
  link        text,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create table if not exists public.notification_reads (
  user_id          uuid        not null references auth.users (id) on delete cascade,
  notification_id  uuid        not null references public.notifications (id) on delete cascade,
  read_at          timestamptz not null default now(),
  primary key (user_id, notification_id)
);

-- -------------------------------------------------------------------------------------
-- 7. Server-only tables: email log + processed Razorpay webhook events (idempotency)
-- -------------------------------------------------------------------------------------
create table if not exists public.email_log (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users (id) on delete set null,
  kind         text        not null,
  to_email     text        not null,
  subject      text        not null,
  status       text        not null check (status in ('sent', 'failed', 'skipped')),
  provider_id  text,
  error        text,
  created_at   timestamptz not null default now()
);

create table if not exists public.webhook_events (
  id           text primary key,          -- x-razorpay-event-id
  event        text        not null,
  received_at  timestamptz not null default now()
);

-- -------------------------------------------------------------------------------------
-- 8. Triggers: create profile on sign-up, keep email in sync, updated_at
-- -------------------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, avatar_url, plan_id, plan_started_at)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'name', ''), split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data ->> 'avatar_url',
    'lionz',
    now()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_email_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.email is distinct from old.email then
    update public.profiles set email = new.email, updated_at = now() where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute function public.handle_user_email_change();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
drop trigger if exists payments_touch on public.payments;
create trigger payments_touch before update on public.payments for each row execute function public.touch_updated_at();

-- Profiles for users who signed up before this schema existed.
insert into public.profiles (id, full_name, email, plan_id, plan_started_at)
select u.id, coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', split_part(u.email, '@', 1)), u.email, 'lionz', now()
from auth.users u
on conflict (id) do nothing;

-- -------------------------------------------------------------------------------------
-- 9. Row-level security + privileges
--    Browsers (anon / authenticated) can only READ their own rows. Users may edit only
--    full_name, avatar_url and email_updates on their own profile. Everything that grants
--    a plan or records money runs on the server with the service-role key.
-- -------------------------------------------------------------------------------------
alter table public.plans              enable row level security;
alter table public.profiles           enable row level security;
alter table public.payments           enable row level security;
alter table public.subscriptions      enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.notifications      enable row level security;
alter table public.notification_reads enable row level security;
alter table public.email_log          enable row level security;
alter table public.webhook_events     enable row level security;

revoke all on public.plans, public.profiles, public.payments, public.subscriptions, public.coupon_redemptions,
              public.notifications, public.notification_reads, public.email_log, public.webhook_events
  from anon, authenticated;

grant select on public.plans to anon, authenticated;
grant select on public.profiles, public.payments, public.subscriptions, public.coupon_redemptions, public.notifications to authenticated;
grant update (full_name, avatar_url, email_updates) on public.profiles to authenticated;
grant select, insert, delete on public.notification_reads to authenticated;
grant all on all tables in schema public to service_role;

drop policy if exists "plans are public" on public.plans;
create policy "plans are public" on public.plans for select to anon, authenticated using (is_active);

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "read own payments" on public.payments;
create policy "read own payments" on public.payments for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "read own subscriptions" on public.subscriptions;
create policy "read own subscriptions" on public.subscriptions for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "read own coupon redemptions" on public.coupon_redemptions;
create policy "read own coupon redemptions" on public.coupon_redemptions for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "read own and global notifications" on public.notifications;
create policy "read own and global notifications" on public.notifications for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));

drop policy if exists "read own notification reads" on public.notification_reads;
create policy "read own notification reads" on public.notification_reads for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "mark own notifications read" on public.notification_reads;
create policy "mark own notifications read" on public.notification_reads for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "unmark own notifications" on public.notification_reads;
create policy "unmark own notifications" on public.notification_reads for delete to authenticated using (user_id = (select auth.uid()));
-- email_log and webhook_events: no policies → only the service role can touch them.

-- -------------------------------------------------------------------------------------
-- 10. Functions
-- -------------------------------------------------------------------------------------

-- The signed-in user's account with the *effective* plan (an expired paid plan counts as Free).
create or replace function public.get_my_account()
returns json language sql stable security invoker set search_path = public as $$
  select json_build_object(
    'id', p.id,
    'full_name', p.full_name,
    'email', p.email,
    'avatar_url', p.avatar_url,
    'email_updates', p.email_updates,
    'plan_id', pl.id,
    'plan_name', pl.name,
    'tier', pl.tier,
    'paid_plan_id', p.plan_id,
    'plan_started_at', p.plan_started_at,
    'plan_expires_at', p.plan_expires_at,
    'expired', (p.plan_expires_at is not null and p.plan_expires_at <= now()),
    'created_at', p.created_at
  )
  from public.profiles p
  join public.plans pl
    on pl.id = case when p.plan_expires_at is null or p.plan_expires_at > now() then p.plan_id else 'lionz' end
  where p.id = (select auth.uid());
$$;
grant execute on function public.get_my_account() to authenticated;

-- Activate (or renew) a plan. SERVER ONLY — called after a verified payment or a valid coupon.
-- Renewing the same plan before it expires extends it from the current expiry date.
-- Idempotent per payment: a second call for the same payment returns the first result.
create or replace function public.activate_plan(p_user uuid, p_plan text, p_source text, p_payment uuid default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_plan   public.plans;
  v_prof   public.profiles;
  v_sub    public.subscriptions;
  v_start  timestamptz := now();
  v_exp    timestamptz;
  v_renew  boolean := false;
begin
  select * into v_plan from public.plans where id = p_plan and is_active;
  if not found then raise exception 'Unknown plan %', p_plan; end if;

  select * into v_prof from public.profiles where id = p_user for update;
  if not found then raise exception 'No profile for user %', p_user; end if;

  if p_payment is not null then
    select * into v_sub from public.subscriptions where payment_id = p_payment;
    if found then
      return json_build_object('subscription_id', v_sub.id, 'plan_id', v_sub.plan_id, 'expires_at', v_sub.expires_at,
                               'renewal', v_sub.renewal, 'duplicate', true);
    end if;
  end if;

  if v_prof.plan_id = p_plan and v_prof.plan_expires_at is not null and v_prof.plan_expires_at > now() then
    v_start := v_prof.plan_expires_at;
    v_renew := true;
  end if;
  v_exp := case when v_plan.validity_days is null then null else v_start + make_interval(days => v_plan.validity_days) end;

  if not v_renew then
    update public.subscriptions set status = 'superseded' where user_id = p_user and status = 'active';
  end if;

  insert into public.subscriptions (user_id, plan_id, source, payment_id, renewal, starts_at, expires_at)
  values (p_user, p_plan, p_source, p_payment, v_renew, v_start, v_exp)
  returning * into v_sub;

  update public.profiles
     set plan_id = p_plan,
         plan_started_at = case when v_renew then plan_started_at else now() end,
         plan_expires_at = v_exp
   where id = p_user;

  return json_build_object('subscription_id', v_sub.id, 'plan_id', p_plan, 'expires_at', v_exp,
                           'renewal', v_renew, 'duplicate', false);
end;
$$;

-- Move every expired paid plan back to Free. SERVER ONLY (daily cron). Returns who expired.
create or replace function public.expire_plans()
returns table (o_user_id uuid, o_plan_id text, o_email text, o_full_name text, o_expired_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select id, plan_id, email, full_name, plan_expires_at from public.profiles
     where plan_expires_at is not null and plan_expires_at <= now()
     for update
  loop
    update public.profiles set plan_id = 'lionz', plan_started_at = now(), plan_expires_at = null, renewal_reminder_for = null where id = r.id;
    update public.subscriptions set status = 'expired' where user_id = r.id and status = 'active';
    insert into public.notifications (user_id, kind, title, body, link)
    values (r.id, 'plan', 'Your plan has expired',
            'Your paid FLARE EDIT plan ended and your account is now on the Free plan. Renew any time.',
            '/account.html?view=dashboard');
    o_user_id := r.id; o_plan_id := r.plan_id; o_email := r.email; o_full_name := r.full_name; o_expired_at := r.plan_expires_at;
    return next;
  end loop;
end;
$$;

revoke execute on function public.activate_plan(uuid, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.expire_plans() from public, anon, authenticated;
grant execute on function public.activate_plan(uuid, text, text, uuid) to service_role;
grant execute on function public.expire_plans() to service_role;

-- -------------------------------------------------------------------------------------
-- 11. First announcement (shows in every user's dashboard)
-- -------------------------------------------------------------------------------------
insert into public.notifications (user_id, kind, title, body, link)
select null, 'feature', 'Welcome to the new FLARE EDIT',
       'Accounts, secure Razorpay checkout and your personal dashboard are live. Paid plans are just ₹3 for 30 days.',
       '/editor.html'
where not exists (select 1 from public.notifications where user_id is null and title = 'Welcome to the new FLARE EDIT');
