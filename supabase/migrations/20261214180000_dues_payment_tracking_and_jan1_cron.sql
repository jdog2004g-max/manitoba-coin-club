-- Manitoba Coin Club Incorporated (MCC)
-- Annual Membership Dues Payment Tracking & Automatic January 1 Suspension Function
-- Postgres 17 / Supabase

-- =============================================================================
-- 1. ADD DUES PAYMENT TRACKING COLUMNS TO public.member_profiles
-- =============================================================================
alter table public.member_profiles
  add column if not exists dues_paid_through_year integer
    check (dues_paid_through_year is null or dues_paid_through_year between 1954 and 2150),
  add column if not exists dues_tier text
    check (dues_tier is null or char_length(trim(dues_tier)) <= 40),
  add column if not exists dues_paid_at timestamptz,
  add column if not exists dues_payment_method text
    check (dues_payment_method is null or char_length(trim(dues_payment_method)) <= 60),
  add column if not exists dues_exempt boolean not null default false,
  add column if not exists auto_suspended_for_year integer
    check (auto_suspended_for_year is null or auto_suspended_for_year between 1954 and 2150);

create index if not exists member_profiles_dues_active_idx
  on public.member_profiles (dues_paid_through_year)
  where status = 'active' and dues_exempt = false;

-- Mark existing Executive Admin accounts as dues-exempt by default (admins are also
-- always excluded from automatic Jan 1 suspension so officers are never locked out)
update public.member_profiles mp
set dues_exempt = true
from public.user_roles ur
where ur.user_id = mp.user_id
  and ur.role = 'admin';

-- =============================================================================
-- 2. DUES ENFORCEMENT AUDIT LOG TABLE
-- =============================================================================
create table if not exists public.dues_enforcement_runs (
  id bigint generated always as identity primary key,
  target_year integer not null check (target_year between 1954 and 2150),
  suspended_count integer not null default 0 check (suspended_count >= 0),
  suspended_usernames text[] not null default '{}',
  triggered_by text not null check (triggered_by in ('scheduled_jan1', 'manual_admin')),
  triggered_by_user_id uuid references auth.users(id) on delete set null,
  run_at timestamptz not null default now()
);

create index if not exists dues_enforcement_runs_run_at_idx
  on public.dues_enforcement_runs (run_at desc);

create index if not exists dues_enforcement_runs_actor_idx
  on public.dues_enforcement_runs (triggered_by_user_id);

revoke all on public.dues_enforcement_runs from anon, authenticated;
grant select on public.dues_enforcement_runs to authenticated;
grant select, insert, update, delete on public.dues_enforcement_runs to service_role;
grant usage, select on all sequences in schema public to service_role;

alter table public.dues_enforcement_runs enable row level security;

drop policy if exists "dues_enforcement_runs_admin_select" on public.dues_enforcement_runs;
create policy "dues_enforcement_runs_admin_select"
  on public.dues_enforcement_runs
  for select
  to authenticated
  using ((select private.is_admin()));

-- =============================================================================
-- 3. AUTOMATIC UNPAID MEMBER SUSPENSION FUNCTION (PRIVATE SCHEMA)
-- =============================================================================
create or replace function private.suspend_unpaid_members(
  p_target_year integer default null,
  p_triggered_by text default 'scheduled_jan1',
  p_actor_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year integer := coalesce(
    p_target_year,
    extract(year from (now() at time zone 'America/Winnipeg'))::integer
  );
  v_usernames text[] := '{}';
  v_count integer := 0;
  v_run_at timestamptz := now();
begin
  with suspended as (
    update public.member_profiles mp
    set
      status = 'suspended',
      auto_suspended_for_year = v_year
    where mp.status = 'active'
      and mp.dues_exempt = false
      and coalesce(mp.dues_paid_through_year, 0) < v_year
      and not exists (
        select 1
        from public.user_roles ur
        where ur.user_id = mp.user_id
          and ur.role = 'admin'
      )
    returning mp.username
  )
  select
    coalesce(array_agg(username order by username), '{}'),
    count(*)::integer
  into v_usernames, v_count
  from suspended;

  insert into public.dues_enforcement_runs (
    target_year,
    suspended_count,
    suspended_usernames,
    triggered_by,
    triggered_by_user_id,
    run_at
  )
  values (
    v_year,
    v_count,
    v_usernames,
    case when p_triggered_by = 'manual_admin' then 'manual_admin' else 'scheduled_jan1' end,
    p_actor_id,
    v_run_at
  );

  return jsonb_build_object(
    'target_year', v_year,
    'suspended_count', v_count,
    'suspended_usernames', to_jsonb(v_usernames),
    'run_at', v_run_at
  );
end;
$$;

revoke all on function private.suspend_unpaid_members(integer, text, uuid) from public, anon, authenticated;
