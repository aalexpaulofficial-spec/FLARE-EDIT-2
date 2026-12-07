-- =====================================================================================
-- Coupon limits you can change in Supabase.
-- Run once: Supabase dashboard → SQL Editor → New query → paste this file → Run.
--
-- Change a limit: Table Editor → coupon_limits → edit max_uses → Save.
-- The website and the Windows app use the new number on the next redemption (no deploy).
-- See who used what: Table Editor → coupon_usage (read-only view).
-- =====================================================================================
create table if not exists public.coupon_limits (
  code_hash   text primary key,                       -- SHA-256 of the code (the code itself is never stored)
  coupon      text not null,                          -- name shown in the dashboard
  max_uses    integer not null check (max_uses >= 0), -- how many accounts may use this code in total
  updated_at  timestamptz not null default now()
);

insert into public.coupon_limits (code_hash, coupon, max_uses) values
  ('f1c1d8e7e56e098cb7b7369d5b46f84b78ea157ccd3168b797e82afdf0dc331d', 'Admin code (…HF3) — permanent ULTRA', 1),
  ('e3df49a5b12ca1aef333fc25943d3c539d8858e7888b4fc6e030130a04ecf8f9', '12-month code (…LJ3) — ULTRA', 4),
  ('a56e7ba6558054bac04cf46ca2a01b1c3b3411a2f9ccaab63e03b314c70e1c57', '6-month code (…HS3) — ULTRA', 4)
on conflict (code_hash) do nothing;

create or replace function public.coupon_limits_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists coupon_limits_touch on public.coupon_limits;
create trigger coupon_limits_touch before update on public.coupon_limits for each row execute function public.coupon_limits_touch();

-- Server only: browsers can't read or change limits.
alter table public.coupon_limits enable row level security;
revoke all on public.coupon_limits from anon, authenticated;

-- Usage at a glance: limit, used, places left.
create or replace view public.coupon_usage with (security_invoker = true) as
select l.coupon,
       l.max_uses,
       count(distinct r.user_id)::int                         as used,
       greatest(l.max_uses - count(distinct r.user_id), 0)::int as places_left,
       l.updated_at                                          as limit_changed_at
from public.coupon_limits l
left join public.coupon_redemptions r on r.code_hash = l.code_hash
group by l.code_hash, l.coupon, l.max_uses, l.updated_at;
revoke all on public.coupon_usage from anon, authenticated;
