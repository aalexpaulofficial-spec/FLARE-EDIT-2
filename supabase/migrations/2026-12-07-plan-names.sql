-- =====================================================================================
-- Readable plan names in Supabase (Table Editor).
-- Run in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
--
-- plan_id stays as it is ('lionz', 'plus', 'pro', 'ultra') — it is the internal ID that the website,
-- the server and every installed Windows app read, so it must not change.
-- This adds what you see next to it:
--   profiles.plan_name   "FLARE EDIT" / "FLARE EDIT PLUS" / ... — the plan stored on the account,
--                        filled in automatically whenever plan_id changes.
--   account_plans (view) one row per account: stored plan, the plan the account actually has now
--                        (including "V2 – Free for 1 Year"), and until when.
-- =====================================================================================

-- 1. Make sure the plan names match the website
update public.plans set name = 'FLARE EDIT'       where id = 'lionz';
update public.plans set name = 'FLARE EDIT PLUS'  where id = 'plus';
update public.plans set name = 'FLARE EDIT PRO'   where id = 'pro';
update public.plans set name = 'FLARE EDIT ULTRA' where id = 'ultra';

-- 2. profiles.plan_name, kept in step with plan_id
alter table public.profiles add column if not exists plan_name text;

create or replace function public.profiles_set_plan_name()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.plan_name := (select name from public.plans where id = new.plan_id);
  return new;
end;
$$;

drop trigger if exists profiles_plan_name on public.profiles;
create trigger profiles_plan_name
  before insert or update of plan_id on public.profiles
  for each row execute function public.profiles_set_plan_name();

update public.profiles p set plan_name = pl.name
from public.plans pl
where pl.id = p.plan_id and p.plan_name is distinct from pl.name;

-- 3. Overview: what every account has right now (Table Editor → account_plans)
create or replace view public.account_plans with (security_invoker = true) as
with promo as (
  select pr.id, pr.title, pr.plan_id, pr.ends_at, pl.tier
  from public.promotions pr
  join public.plans pl on pl.id = pr.plan_id
  where pr.active and now() >= pr.starts_at and now() < pr.ends_at
  order by pl.tier desc, pr.ends_at desc
  limit 1
),
acc as (
  select p.id, p.email, p.full_name, p.plan_id, p.plan_expires_at, p.created_at,
         case when p.plan_expires_at is null or p.plan_expires_at > now() then p.plan_id else 'lionz' end as eff_id
  from public.profiles p
)
select
  acc.email,
  acc.full_name,
  stored.name                                                         as stored_plan,
  case when promo.tier > base.tier then promo_pl.name else base.name end as current_plan,
  case when promo.tier > base.tier then 'V2 – Free for 1 Year'
       when acc.plan_id <> 'lionz' and acc.plan_expires_at is null then 'Permanent'
       when acc.plan_id <> 'lionz' and acc.plan_expires_at <= now() then 'Expired → Free'
       when acc.plan_id <> 'lionz' then 'Paid / coupon'
       else 'Free' end                                                 as how,
  case when promo.tier > base.tier then promo.ends_at
       when acc.eff_id <> 'lionz' then acc.plan_expires_at end         as valid_until,
  acc.plan_id,
  acc.created_at,
  acc.id
from acc
join public.plans stored  on stored.id = acc.plan_id
join public.plans base    on base.id   = acc.eff_id
left join promo           on true
left join public.plans promo_pl on promo_pl.id = promo.plan_id
order by acc.created_at desc;

-- Admin-only: not readable through the public API
revoke all on public.account_plans from anon, authenticated;

notify pgrst, 'reload schema';

-- 4. Check
select email, stored_plan, current_plan, how, valid_until from public.account_plans limit 20;
