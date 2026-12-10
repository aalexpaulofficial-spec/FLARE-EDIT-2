-- =====================================================================================
-- Plan names exactly as on the landing page (flareedit.com → Plans: FREE · PLUS · PRO · ULTRA).
-- Run in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
--
-- The id column ('lionz', 'plus', 'pro', 'ultra') is the internal code that the website, the payment
-- server, every account (profiles.plan_id) and the installed Windows apps look plans up by, so it
-- stays as it is. 'lionz' = the FREE plan. Admins read the name columns instead:
--   name          full name used in emails, receipts and notifications ("FLARE EDIT FREE" …)
--   landing_name  the name shown on the landing page ("FREE", "PLUS", "PRO", "ULTRA")
-- =====================================================================================

-- 1. Landing-page names
alter table public.plans add column if not exists landing_name text;
alter table public.profiles add column if not exists plan_name text;

update public.plans set name = 'FLARE EDIT FREE',  landing_name = 'FREE'  where id = 'lionz';
update public.plans set name = 'FLARE EDIT PLUS',  landing_name = 'PLUS'  where id = 'plus';
update public.plans set name = 'FLARE EDIT PRO',   landing_name = 'PRO'   where id = 'pro';
update public.plans set name = 'FLARE EDIT ULTRA', landing_name = 'ULTRA' where id = 'ultra';

-- 2. Notes shown in Table Editor when you hover a column header
comment on table  public.plans              is 'FLARE EDIT plans as on flareedit.com: FREE, PLUS, PRO, ULTRA.';
comment on column public.plans.id           is 'Internal plan code — do not change. lionz = FREE, plus = PLUS, pro = PRO, ultra = ULTRA.';
comment on column public.plans.name         is 'Full plan name used in emails, receipts and notifications.';
comment on column public.plans.landing_name is 'Plan name exactly as shown on the landing page.';
comment on column public.profiles.plan_id   is 'Internal plan code (see plans.id). lionz = FREE.';
comment on column public.profiles.plan_name is 'Plan name, filled in automatically from plans.name.';

-- 3. Accounts show the new name straight away (the trigger keeps it in step from now on)
update public.profiles p set plan_name = pl.name
from public.plans pl
where pl.id = p.plan_id and p.plan_name is distinct from pl.name;

notify pgrst, 'reload schema';

-- 4. Check
select id, landing_name, name, tier, price_paise, validity_days from public.plans order by tier;
