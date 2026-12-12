-- =====================================================================================
-- FLARE EDIT codes, part 2 — run once: SQL Editor → New query → paste → Run. Safe to run again.
--
--  1. Discount codes can now be up to 100% off (100 = the plan for free; the checkout then
--     activates the plan without opening Razorpay).
--  2. Access codes (Dashboard) can unlock a chosen plan: coupons.plan_id = 'pro' or 'ultra'
--     (empty = ULTRA, as before). The admin code always unlocks permanent ULTRA.
--  3. Table Editor → coupon_usage shows every code: what it gives, how many used it, places left.
-- =====================================================================================

-- 1. Discounts up to 100%  (also creates the discount columns if 2026-12-10-pricing-v3.sql wasn't run)
alter table public.coupons add column if not exists percent_off integer;
alter table public.coupons add column if not exists plans text[];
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
  check ((kind = 'discount' and percent_off between 1 and 100) or (kind <> 'discount' and percent_off is null));
comment on column public.coupons.percent_off is 'Discount codes only: percent off the checkout price (1–100; 100 = free).';

-- 2. Which plan an access code unlocks
alter table public.coupons add column if not exists plan_id text references public.plans (id);
alter table public.coupons drop constraint if exists coupons_plan_id_check;
alter table public.coupons add constraint coupons_plan_id_check
  check (plan_id is null or (kind = 'timed' and plan_id in ('plus', 'pro', 'ultra')));
comment on column public.coupons.plan_id is 'Access (timed) codes only: plan it unlocks — plus, pro or ultra. Empty = ultra.';

-- 3. Usage at a glance
drop view if exists public.coupon_usage;
create view public.coupon_usage with (security_invoker = true) as
select c.code,
       c.kind,
       case c.kind
         when 'admin'    then 'Permanent ULTRA'
         when 'discount' then c.percent_off || '% off' || coalesce(' — ' || array_to_string(c.plans, ', '), ' — all paid plans')
         else upper(coalesce(c.plan_id, 'ultra')) || ' for ' || c.months || ' months'
       end                                                         as gives,
       c.max_uses,
       count(distinct r.user_id)::int                              as used,
       greatest(c.max_uses - count(distinct r.user_id), 0)::int    as places_left,
       c.active,
       c.note,
       c.updated_at
from public.coupons c
left join public.coupon_redemptions r on r.coupon_id = c.id
group by c.id
order by c.kind, c.code;
revoke all on public.coupon_usage from anon, authenticated;

notify pgrst, 'reload schema';
