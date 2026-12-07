-- =====================================================================================
-- Restore "V2 – Free for 1 Year" (FLARE EDIT PLUS free 7 Dec 2026 → 7 Dec 2027).
-- Run in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Use it if the promotion stops showing on flareedit.com (row deleted, unticked, dates changed
-- or read access removed). It does not touch paid plans, coupons or payments.
-- =====================================================================================

-- 1. The promotion row: present, switched on, correct dates
insert into public.promotions (id, plan_id, title, starts_at, ends_at, active)
values ('v2-free-year', 'plus', 'FLARE EDIT PLUS — free for 1 year', '2026-12-07 00:00:00+05:30', '2027-12-07 00:00:00+05:30', true)
on conflict (id) do update set
  plan_id   = excluded.plan_id,
  title     = excluded.title,
  starts_at = excluded.starts_at,
  ends_at   = excluded.ends_at,
  active    = true;

-- 2. Everyone (the website and the app) may read promotions; only the server can change them
alter table public.promotions enable row level security;
grant select on public.promotions to anon, authenticated;
drop policy if exists "promotions are public" on public.promotions;
create policy "promotions are public" on public.promotions for select to anon, authenticated using (true);

-- 3. Make the API see it straight away
notify pgrst, 'reload schema';

-- 4. Check: should return one row with active = true and running_now = true
select id, plan_id, active, starts_at, ends_at, (active and now() >= starts_at and now() < ends_at) as running_now
from public.promotions;
