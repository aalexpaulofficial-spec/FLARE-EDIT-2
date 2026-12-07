-- =====================================================================================
-- FLARE EDIT PLUS (V2) — free for everyone for one year.
-- Run once: Supabase dashboard → SQL Editor → New query → paste this file → Run.
-- Safe to run again.
--
-- While a promotion is running, every account below its plan gets that plan (here: free
-- accounts get FLARE EDIT PLUS). Paid PLUS / PRO / ULTRA accounts are not affected.
-- It ends by itself at ends_at; the website, the Windows app and the server all read this table.
--
-- Change it later in Table Editor → promotions:
--   ends_at   move the end date (users are notified 7 days and 1 day before it)
--   active    untick to stop the promotion immediately
-- =====================================================================================

-- 1. Promotions
create table if not exists public.promotions (
  id              text primary key,
  plan_id         text not null references public.plans (id),
  title           text not null,
  starts_at       timestamptz not null,
  ends_at         timestamptz not null,
  active          boolean not null default true,
  notified_7d_at  timestamptz,           -- set by the daily job when the 7-day notice went out
  notified_1d_at  timestamptz,           -- set by the daily job when the 1-day notice went out
  created_at      timestamptz not null default now(),
  constraint promotions_dates check (ends_at > starts_at)
);

insert into public.promotions (id, plan_id, title, starts_at, ends_at) values
  ('v2-free-year', 'plus', 'FLARE EDIT PLUS — free for 1 year', '2026-12-07 00:00:00+05:30', '2027-12-07 00:00:00+05:30')
on conflict (id) do nothing;

-- Everyone (the website too) may read promotions; only the server can change them.
alter table public.promotions enable row level security;
revoke all on public.promotions from anon, authenticated;
grant select on public.promotions to anon, authenticated;
drop policy if exists "promotions are public" on public.promotions;
create policy "promotions are public" on public.promotions for select to anon, authenticated using (true);

-- 2. The signed-in user's account, with a running promotion applied.
--    Same fields as before, plus `promo` ({ id, title, ends_at }) when the plan comes from a promotion.
create or replace function public.get_my_account()
returns json language sql stable security invoker set search_path = public as $$
  with me as (
    select p.*,
           case when p.plan_expires_at is null or p.plan_expires_at > now() then p.plan_id else 'lionz' end as eff_id
    from public.profiles p
    where p.id = (select auth.uid())
  ),
  promo as (
    select pr.id, pr.title, pr.plan_id, pr.ends_at, pl.tier
    from public.promotions pr
    join public.plans pl on pl.id = pr.plan_id
    where pr.active and now() >= pr.starts_at and now() < pr.ends_at
    order by pl.tier desc, pr.ends_at desc
    limit 1
  ),
  x as (
    select me.*, base.tier as base_tier,
           (promo.id is not null and promo.tier > base.tier) as via_promo,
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
    'promo', case when x.via_promo then json_build_object('id', x.promo_id, 'title', x.promo_title, 'ends_at', x.promo_ends) end
  )
  from x
  join public.plans pl on pl.id = case when x.via_promo then x.promo_plan else x.eff_id end;
$$;
grant execute on function public.get_my_account() to authenticated;

-- 3. Make the API see the changes straight away
notify pgrst, 'reload schema';
