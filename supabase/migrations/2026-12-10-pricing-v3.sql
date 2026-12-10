-- =====================================================================================
-- FLARE EDIT pricing v3 (1 / 10 / 20 / 48-month plans) — database part.
-- Run in Supabase → SQL Editor → New query → paste → Run, AT THE SAME TIME as the deploy that
-- ships this pricing (not before: the moment this runs, new sign-ups stop getting free PLUS).
-- All-or-nothing; safe to run again.
--
--  1. Free PLUS promotion: only accounts created before now keep it (until its end date, 7 Dec 2027).
--     New accounts start on FREE. Reminder steps at 30 / 7 / 1 day before it ends.
--  2. AI generation credits (FLARE VISION / FLARE MOTION): monthly usage table + atomic spend / refund.
--  3. profiles.ai_credits_until — credits run during paid days only (not the PLUS / PRO bonus year).
--  4. Discount codes for the checkout: coupons.kind = 'discount', percent_off, plans.
-- =====================================================================================
begin;

-- 1. Promotion cut-off ----------------------------------------------------------------
alter table public.promotions add column if not exists eligible_before timestamptz;   -- null = everyone
alter table public.promotions add column if not exists notified_30d_at timestamptz;
comment on column public.promotions.eligible_before is 'Only accounts created before this get the promotion. Null = every account.';
update public.promotions set eligible_before = now() where id = 'v2-free-year' and eligible_before is null;

-- 3. Credits window on the profile (needed by get_my_account below) -------------------
alter table public.profiles add column if not exists ai_credits_until timestamptz;
comment on column public.profiles.ai_credits_until is 'AI generation credits run until this time (paid days of the latest purchase). Set by the server.';
-- Plans bought before this change keep credits until their plan ends.
update public.profiles set ai_credits_until = plan_expires_at
where ai_credits_until is null and plan_expires_at is not null and plan_expires_at > now()
  and plan_id not in ('free', 'lionz');

-- The signed-in user's account, with a promotion applied only when the account qualifies.
create or replace function public.get_my_account()
returns json language sql stable security invoker set search_path = public as $$
  with freeplan as (
    select coalesce((select id from public.plans where id = 'free'), 'lionz') as id
  ),
  me as (
    select p.*,
           case when p.plan_expires_at is null or p.plan_expires_at > now() then p.plan_id else (select id from freeplan) end as eff_id
    from public.profiles p
    where p.id = (select auth.uid())
  ),
  promo as (
    select pr.id, pr.title, pr.plan_id, pr.ends_at, pr.eligible_before, pl.tier
    from public.promotions pr
    join public.plans pl on pl.id = pr.plan_id
    where pr.active and now() >= pr.starts_at and now() < pr.ends_at
    order by pl.tier desc, pr.ends_at desc
    limit 1
  ),
  x as (
    select me.*, base.tier as base_tier,
           (promo.id is not null and promo.tier > base.tier
             and (promo.eligible_before is null or me.created_at < promo.eligible_before)) as via_promo,
           promo.id as promo_id, promo.title as promo_title, promo.plan_id as promo_plan, promo.ends_at as promo_ends
    from me
    join public.plans base on base.id = me.eff_id
    left join promo on true
  )
  select json_build_object(
    'id', x.id,
    'full_name', x.full_name,
    'email', x.email,
    'avatar_url', x.avatar_url,
    'email_updates', x.email_updates,
    'plan_id', pl.id,
    'plan_name', pl.name,
    'tier', pl.tier,
    'paid_plan_id', x.plan_id,
    'plan_started_at', case when x.via_promo then null else x.plan_started_at end,
    'plan_expires_at', case when x.via_promo then x.promo_ends else x.plan_expires_at end,
    'expired', (not x.via_promo) and (x.plan_expires_at is not null and x.plan_expires_at <= now()),
    'created_at', x.created_at,
    'ai_credits_until', case when x.via_promo then null else x.ai_credits_until end,
    'promo', case when x.via_promo then json_build_object('id', x.promo_id, 'title', x.promo_title, 'ends_at', x.promo_ends) end
  )
  from x
  join public.plans pl on pl.id = case when x.via_promo then x.promo_plan else x.eff_id end;
$$;
grant execute on function public.get_my_account() to authenticated;

-- 2. AI credits -----------------------------------------------------------------------
create table if not exists public.ai_usage (
  user_id    uuid not null references auth.users (id) on delete cascade,
  month      date not null,                -- first day of the month (UTC)
  used       integer not null default 0 check (used >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, month)
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
grant select on public.ai_usage to authenticated;
drop policy if exists "own ai usage" on public.ai_usage;
create policy "own ai usage" on public.ai_usage for select to authenticated using (user_id = (select auth.uid()));

-- Take p_cost credits if that stays within p_limit. Returns the new total used, or -1 when refused.
create or replace function public.spend_ai_credits(p_user uuid, p_month date, p_cost integer, p_limit integer)
returns integer language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  if p_cost <= 0 then return coalesce((select used from public.ai_usage where user_id = p_user and month = p_month), 0); end if;
  insert into public.ai_usage as u (user_id, month, used) values (p_user, p_month, 0)
  on conflict (user_id, month) do nothing;
  update public.ai_usage set used = used + p_cost, updated_at = now()
  where user_id = p_user and month = p_month and used + p_cost <= p_limit
  returning used into v;
  return coalesce(v, -1);
end $$;

create or replace function public.refund_ai_credits(p_user uuid, p_month date, p_cost integer)
returns void language sql security definer set search_path = public as $$
  update public.ai_usage set used = greatest(0, used - p_cost), updated_at = now() where user_id = p_user and month = p_month;
$$;
revoke all on function public.spend_ai_credits(uuid, date, integer, integer) from public, anon, authenticated;
revoke all on function public.refund_ai_credits(uuid, date, integer) from public, anon, authenticated;
grant execute on function public.spend_ai_credits(uuid, date, integer, integer) to service_role;
grant execute on function public.refund_ai_credits(uuid, date, integer) to service_role;

-- 4. Discount codes -------------------------------------------------------------------
alter table public.coupons add column if not exists percent_off integer;
alter table public.coupons add column if not exists plans text[];      -- null / empty = every paid plan
do $$
declare r record;
begin
  for r in select conname from pg_constraint
           where conrelid = 'public.coupons'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%'
  loop
    execute format('alter table public.coupons drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.coupons add constraint coupons_kind_check check (kind in ('admin', 'timed', 'discount'));
alter table public.coupons drop constraint if exists coupons_percent_off_check;
alter table public.coupons add constraint coupons_percent_off_check
  check ((kind = 'discount' and percent_off between 1 and 90) or (kind <> 'discount' and percent_off is null));
comment on column public.coupons.percent_off is 'Discount codes only: percent off the checkout price (1–90).';
comment on column public.coupons.plans is 'Discount codes only: plans it applies to, e.g. {pro,ultra}. Empty = all paid plans.';
-- Example (Table Editor → coupons → Insert row):  code LAUNCH20 · kind discount · percent_off 20 · max_uses 100 · plans {pro,ultra}

commit;
notify pgrst, 'reload schema';

-- Check
select id, ends_at, eligible_before from public.promotions;
select count(*) filter (where created_at < (select eligible_before from public.promotions where id = 'v2-free-year')) as keep_free_plus_until_dec_2027,
       count(*) as all_accounts
from public.profiles;
