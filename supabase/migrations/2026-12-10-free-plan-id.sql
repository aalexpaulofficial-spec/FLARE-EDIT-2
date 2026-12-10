-- =====================================================================================
-- Rename the free plan's id from 'lionz' to 'free' — everywhere in the database.
-- Run in Supabase → SQL Editor → New query → paste → Run.
--
-- Run it ONLY AFTER the website/API that accepts 'free' is live (it is from 2026-12-10) and
-- FLARE EDIT for Windows 1.0.13 is published. All-or-nothing: if any step fails, nothing changes.
-- Safe to run again (a second run finds nothing left to rename).
-- =====================================================================================
begin;

-- 1. Every foreign key that points at plans.id (profiles, payments, subscriptions, coupon_redemptions,
--    promotions, …) follows the rename by itself: re-create them with ON UPDATE CASCADE.
do $$
declare r record; def text;
begin
  for r in
    select c.conname, c.conrelid::regclass as tbl, pg_get_constraintdef(c.oid) as d
    from pg_constraint c
    where c.contype = 'f' and c.confrelid = 'public.plans'::regclass
  loop
    def := regexp_replace(r.d, '\s+ON UPDATE (NO ACTION|RESTRICT|CASCADE|SET NULL|SET DEFAULT)', '', 'i');
    def := regexp_replace(def, '(REFERENCES\s+\S+\s*\([^)]*\))', '\1 ON UPDATE CASCADE', 'i');
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I %s', r.tbl, r.conname, def);
  end loop;
end $$;

-- 2. The rename itself (cascades to every account, payment, subscription, redemption and promotion).
update public.plans set id = 'free' where id = 'lionz';

-- 3. Any other text column holding a plan id without a foreign key.
do $$
declare r record;
begin
  for r in
    select c.table_name, c.column_name
    from information_schema.columns c
    join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name and t.table_type = 'BASE TABLE'
    where c.table_schema = 'public' and c.column_name like '%plan%' and c.data_type = 'text'
  loop
    execute format('update public.%I set %I = %L where %I = %L', r.table_name, r.column_name, 'free', r.column_name, 'lionz');
  end loop;
end $$;

-- 4. Column defaults (profiles.plan_id default 'lionz' → 'free').
do $$
declare r record;
begin
  for r in
    select table_name, column_name, column_default
    from information_schema.columns
    where table_schema = 'public' and column_default like '%''lionz''%'
  loop
    execute format('alter table public.%I alter column %I set default %s', r.table_name, r.column_name,
                   replace(r.column_default, '''lionz''', '''free'''));
  end loop;
end $$;

-- 5. Database functions that mention 'lionz' (new-account setup, expiry job, get_my_account, …).
do $$
declare r record;
begin
  for r in
    select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.prosrc like '%lionz%'
  loop
    execute replace(pg_get_functiondef(r.oid), 'lionz', 'free');
  end loop;
end $$;

-- 6. Views that mention 'lionz' (account_plans, …), keeping their options (security_invoker).
do $$
declare r record; opts text;
begin
  for r in
    select c.oid, c.relname, c.reloptions from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v' and pg_get_viewdef(c.oid) like '%lionz%'
  loop
    opts := case when r.reloptions is null then '' else ' with (' || array_to_string(r.reloptions, ', ') || ')' end;
    execute format('create or replace view public.%I%s as %s', r.relname, opts, replace(pg_get_viewdef(r.oid), 'lionz', 'free'));
  end loop;
end $$;

-- 7. Check constraints that list plan ids.
do $$
declare r record;
begin
  for r in
    select c.conname, c.conrelid::regclass as tbl, pg_get_constraintdef(c.oid) as d
    from pg_constraint c join pg_namespace n on n.oid = c.connamespace
    where n.nspname = 'public' and c.contype = 'c' and pg_get_constraintdef(c.oid) like '%lionz%'
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I %s', r.tbl, r.conname, replace(r.d, 'lionz', 'free'));
  end loop;
end $$;

-- 8. Names as on the landing page, and notes for admins.
alter table public.plans add column if not exists landing_name text;
update public.plans set name = 'FLARE EDIT FREE',  landing_name = 'FREE'  where id = 'free';
update public.plans set name = 'FLARE EDIT PLUS',  landing_name = 'PLUS'  where id = 'plus';
update public.plans set name = 'FLARE EDIT PRO',   landing_name = 'PRO'   where id = 'pro';
update public.plans set name = 'FLARE EDIT ULTRA', landing_name = 'ULTRA' where id = 'ultra';
comment on column public.plans.id is 'Plan code: free, plus, pro, ultra.';
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'plan_name') then
    update public.profiles p set plan_name = pl.name from public.plans pl where pl.id = p.plan_id and p.plan_name is distinct from pl.name;
  end if;
end $$;

commit;
notify pgrst, 'reload schema';

-- 9. Check — every line should say 0, and the plans list should start with "free".
select 'plans still called lionz'          as what, count(*) as left from public.plans where id = 'lionz'
union all select 'accounts on lionz',       count(*) from public.profiles where plan_id = 'lionz'
union all select 'functions mentioning lionz', count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosrc like '%lionz%'
union all select 'views mentioning lionz',  count(*) from pg_views where schemaname = 'public' and definition like '%lionz%'
union all select 'defaults mentioning lionz', count(*) from information_schema.columns where table_schema = 'public' and column_default like '%lionz%'
union all select 'policies mentioning lionz', count(*) from pg_policies where schemaname = 'public' and (coalesce(qual, '') like '%lionz%' or coalesce(with_check, '') like '%lionz%');
select id, landing_name, name, tier from public.plans order by tier;
