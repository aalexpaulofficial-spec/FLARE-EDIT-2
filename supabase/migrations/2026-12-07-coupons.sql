-- =====================================================================================
-- FLARE EDIT coupons — managed in Supabase.  Run once: SQL Editor → New query → paste → Run.
-- Safe to run again (it never overwrites coupons you've edited).
--
-- Afterwards, in Table Editor → coupons you can change, per coupon:
--   code      the text people type (saved in capitals). Renaming keeps its usage count; the old text stops working.
--   months    how many months of ULTRA a 'timed' code gives (1–120)
--   max_uses  how many accounts can use it in total (0 = nobody else)
--   active    untick to switch the code off
--   kind      'timed' (anyone) or 'admin' (permanent ULTRA, administrator accounts only)
-- Add a new coupon: Insert row → fill code, kind 'timed', months, max_uses.
-- See usage: Table Editor → coupon_usage.
-- =====================================================================================

-- 1. Coupons
create table if not exists public.coupons (
  id          text primary key default ('coupon-' || substr(gen_random_uuid()::text, 1, 8)),
  code        text not null unique check (length(code) between 4 and 64),
  code_hash   text not null unique,                    -- SHA-256 of the code, filled in automatically
  kind        text not null default 'timed' check (kind in ('admin', 'timed')),
  months      integer check (months between 1 and 120),
  max_uses    integer not null default 1 check (max_uses >= 0),
  active      boolean not null default true,
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint coupons_timed_needs_months check (kind = 'admin' or months is not null)
);

-- Codes are matched in capitals without surrounding spaces, the same way the server reads what people type,
-- and their SHA-256 (code_hash) is what the server looks up.
create or replace function public.coupons_normalise() returns trigger language plpgsql as $$
begin
  new.code := upper(btrim(new.code));
  new.code_hash := encode(sha256(convert_to(new.code, 'UTF8')), 'hex');
  if new.kind = 'admin' then new.months := null; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists coupons_normalise on public.coupons;
create trigger coupons_normalise before insert or update on public.coupons
  for each row execute function public.coupons_normalise();

insert into public.coupons (id, code, kind, months, max_uses, note) values
  ('admin',     'ADMIN-CODE-HERE', 'admin', null, 1, 'Permanent ULTRA — administrator accounts only'),
  ('ultra-12m', '12-MONTH-CODE-HERE',   'timed', 12,   4, 'ULTRA for 12 months'),
  ('ultra-6m',  '6-MONTH-CODE-HERE',    'timed', 6,    4, 'ULTRA for 6 months')
on conflict (id) do nothing;

-- Server only: browsers can't read or change coupons.
alter table public.coupons enable row level security;
revoke all on public.coupons from anon, authenticated;
revoke all on function public.coupons_normalise() from anon, authenticated;

-- 2. Link redemptions to their coupon (so renaming a code keeps its count)
alter table public.coupon_redemptions
  add column if not exists coupon_id text references public.coupons (id) on update cascade on delete set null;
update public.coupon_redemptions r set coupon_id = c.id
  from public.coupons c where r.coupon_id is null and r.code_hash = c.code_hash;
create index if not exists coupon_redemptions_coupon_idx on public.coupon_redemptions (coupon_id);

-- 3. Earlier "coupon_limits" setup (if it was run): keep its numbers, then remove it
do $$
begin
  if to_regclass('public.coupon_limits') is not null then
    update public.coupons c set max_uses = l.max_uses from public.coupon_limits l where l.code_hash = c.code_hash;
  end if;
end $$;
drop view if exists public.coupon_usage;
drop table if exists public.coupon_limits;
drop function if exists public.coupon_limits_touch();

-- 4. Usage at a glance
create view public.coupon_usage with (security_invoker = true) as
select c.code,
       c.kind,
       case when c.kind = 'admin' then 'Permanent' else c.months || ' months' end as gives_ultra_for,
       c.max_uses,
       count(distinct r.user_id)::int                             as used,
       greatest(c.max_uses - count(distinct r.user_id), 0)::int   as places_left,
       c.active,
       c.updated_at
from public.coupons c
left join public.coupon_redemptions r on r.coupon_id = c.id
group by c.id
order by c.kind, c.code;
revoke all on public.coupon_usage from anon, authenticated;

-- 5. Make the API see the new table straight away
notify pgrst, 'reload schema';
