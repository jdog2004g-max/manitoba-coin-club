-- Manitoba Coin Club Incorporated (MCC)
-- Initial Schema, Row-Level Security (RLS), Private Storage Buckets, and Factual Seed Data
-- Postgres 17 / Supabase

-- =============================================================================
-- 1. PRIVATE SCHEMA & AUTHORIZATION HELPER FUNCTIONS
-- =============================================================================
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =============================================================================
-- 2. TABLES
-- =============================================================================

-- 2.1 User Roles (member vs admin) — managed via Supabase Dashboard / SQL / Service Role
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('member', 'admin')),
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_roles_role_idx on public.user_roles (role);

create trigger user_roles_set_updated_at
  before update on public.user_roles
  for each row execute function private.set_updated_at();

-- Helper functions in non-exposed private schema using explicit (select auth.uid())
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role = 'admin'
  );
$$;

create or replace function private.is_club_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = (select auth.uid())
      and role in ('member', 'admin')
  );
$$;

revoke all on function private.is_admin() from public;
revoke all on function private.is_club_member() from public;
grant execute on function private.is_admin() to authenticated;
grant execute on function private.is_club_member() to authenticated;

-- 2.2 Monthly Club Meetings
create table if not exists public.meetings (
  id bigint generated always as identity primary key,
  meeting_date date not null,
  start_time text not null default '2:00 PM Central',
  end_time text,
  title text not null default 'Monthly Club Meeting',
  speaker_name text,
  speaker_topic text,
  location_name text not null default 'Winnipeg Royal Canadian Mint',
  location_address text not null default '520 Lagimodiere Blvd, Winnipeg, MB R2J 3E7',
  notes text,
  is_cancelled boolean not null default false,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists meetings_date_published_idx
  on public.meetings (meeting_date asc)
  where is_published = true;

create trigger meetings_set_updated_at
  before update on public.meetings
  for each row execute function private.set_updated_at();

-- 2.3 Annual Coin Shows & Special Events
create table if not exists public.events (
  id bigint generated always as identity primary key,
  title text not null,
  event_type text not null default 'coin_show' check (event_type in ('coin_show', 'special', 'outing')),
  date_label text not null,
  start_date date,
  end_date date,
  hours_summary text,
  venue_name text not null,
  venue_address text,
  admission_info text,
  dealer_info text,
  description text,
  is_featured boolean not null default false,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists events_featured_published_idx
  on public.events (is_featured desc, start_date asc nulls last)
  where is_published = true;

create trigger events_set_updated_at
  before update on public.events
  for each row execute function private.set_updated_at();

-- 2.4 Club Announcements (public or members-only)
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  title text not null,
  body text not null,
  audience text not null default 'public' check (audience in ('public', 'members')),
  is_pinned boolean not null default false,
  published_at timestamptz not null default now(),
  expires_at timestamptz,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists announcements_audience_published_idx
  on public.announcements (audience, is_pinned desc, published_at desc)
  where is_published = true;

create trigger announcements_set_updated_at
  before update on public.announcements
  for each row execute function private.set_updated_at();

-- 2.5 Monthly Newsletter Archive (Bison Tales — Member-Only)
create table if not exists public.newsletters (
  id bigint generated always as identity primary key,
  title text not null,
  issue_year integer not null check (issue_year between 1954 and 2100),
  issue_month integer not null check (issue_month between 1 and 12),
  issue_label text,
  summary text,
  storage_path text not null unique,
  file_name text not null,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists newsletters_year_month_idx
  on public.newsletters (issue_year desc, issue_month desc);

create index if not exists newsletters_uploaded_by_idx
  on public.newsletters (uploaded_by);

create trigger newsletters_set_updated_at
  before update on public.newsletters
  for each row execute function private.set_updated_at();

-- 2.6 Member-Only Documents (Meeting Minutes, Library Lists, Auction Lists)
create table if not exists public.member_documents (
  id bigint generated always as identity primary key,
  title text not null,
  category text not null check (category in ('minutes', 'library', 'auction', 'bylaws', 'other')),
  document_date date,
  summary text,
  body text,
  storage_path text,
  file_name text,
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists member_documents_category_date_idx
  on public.member_documents (category, document_date desc nulls last, created_at desc);

create index if not exists member_documents_uploaded_by_idx
  on public.member_documents (uploaded_by);

create trigger member_documents_set_updated_at
  before update on public.member_documents
  for each row execute function private.set_updated_at();

-- 2.7 Dynamic Site Settings (Executive Board Roster, Contact Info, etc.)
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create trigger site_settings_set_updated_at
  before update on public.site_settings
  for each row execute function private.set_updated_at();

-- =============================================================================
-- 3. EXPLICIT TABLE PRIVILEGES (LEAST PRIVILEGE)
-- =============================================================================
revoke all on public.user_roles from anon, authenticated;
grant select on public.user_roles to authenticated;

revoke all on public.meetings from anon, authenticated;
grant select on public.meetings to anon;
grant select, insert, update, delete on public.meetings to authenticated;

revoke all on public.events from anon, authenticated;
grant select on public.events to anon;
grant select, insert, update, delete on public.events to authenticated;

revoke all on public.announcements from anon, authenticated;
grant select on public.announcements to anon;
grant select, insert, update, delete on public.announcements to authenticated;

revoke all on public.newsletters from anon, authenticated;
grant select, insert, update, delete on public.newsletters to authenticated;

revoke all on public.member_documents from anon, authenticated;
grant select, insert, update, delete on public.member_documents to authenticated;

revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon;
grant select, insert, update, delete on public.site_settings to authenticated;

-- =============================================================================
-- 4. ROW-LEVEL SECURITY (RLS) POLICIES
-- =============================================================================

-- 4.1 user_roles
alter table public.user_roles enable row level security;

create policy "Users can view their own role or admins view all"
  on public.user_roles
  for select
  to authenticated
  using ((select auth.uid()) = user_id or (select private.is_admin()));

-- 4.2 meetings
alter table public.meetings enable row level security;

create policy "Public can view published meetings"
  on public.meetings
  for select
  to anon
  using (is_published = true);

create policy "Authenticated can view published meetings and admins view all"
  on public.meetings
  for select
  to authenticated
  using (is_published = true or (select private.is_admin()));

create policy "Admins can insert meetings"
  on public.meetings
  for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins can update meetings"
  on public.meetings
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins can delete meetings"
  on public.meetings
  for delete
  to authenticated
  using ((select private.is_admin()));

-- 4.3 events
alter table public.events enable row level security;

create policy "Public can view published events"
  on public.events
  for select
  to anon
  using (is_published = true);

create policy "Authenticated can view published events and admins view all"
  on public.events
  for select
  to authenticated
  using (is_published = true or (select private.is_admin()));

create policy "Admins can insert events"
  on public.events
  for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins can update events"
  on public.events
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins can delete events"
  on public.events
  for delete
  to authenticated
  using ((select private.is_admin()));

-- 4.4 announcements
alter table public.announcements enable row level security;

create policy "Public can view published public announcements"
  on public.announcements
  for select
  to anon
  using (audience = 'public' and is_published = true);

create policy "Authenticated members can view public and member announcements"
  on public.announcements
  for select
  to authenticated
  using (
    (audience = 'public' and is_published = true)
    or (audience = 'members' and is_published = true and (select private.is_club_member()))
    or (select private.is_admin())
  );

create policy "Admins can insert announcements"
  on public.announcements
  for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins can update announcements"
  on public.announcements
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins can delete announcements"
  on public.announcements
  for delete
  to authenticated
  using ((select private.is_admin()));

-- 4.5 newsletters (Member-Only)
alter table public.newsletters enable row level security;

create policy "Club members can view newsletters"
  on public.newsletters
  for select
  to authenticated
  using ((select private.is_club_member()));

create policy "Admins can insert newsletters"
  on public.newsletters
  for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins can update newsletters"
  on public.newsletters
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins can delete newsletters"
  on public.newsletters
  for delete
  to authenticated
  using ((select private.is_admin()));

-- 4.6 member_documents (Member-Only)
alter table public.member_documents enable row level security;

create policy "Club members can view member documents"
  on public.member_documents
  for select
  to authenticated
  using ((select private.is_club_member()));

create policy "Admins can insert member documents"
  on public.member_documents
  for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins can update member documents"
  on public.member_documents
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins can delete member documents"
  on public.member_documents
  for delete
  to authenticated
  using ((select private.is_admin()));

-- 4.7 site_settings
alter table public.site_settings enable row level security;

create policy "Public can view site settings"
  on public.site_settings
  for select
  to anon, authenticated
  using (true);

create policy "Admins can insert site settings"
  on public.site_settings
  for insert
  to authenticated
  with check ((select private.is_admin()));

create policy "Admins can update site settings"
  on public.site_settings
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins can delete site settings"
  on public.site_settings
  for delete
  to authenticated
  using ((select private.is_admin()));

-- =============================================================================
-- 5. PRIVATE STORAGE BUCKETS & STORAGE RLS POLICIES
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('newsletters', 'newsletters', false, 26214400, array['application/pdf']),
  ('member-docs', 'member-docs', false, 26214400, array[
    'application/pdf',
    'text/plain',
    'text/csv',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Club members can read private club files"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in ('newsletters', 'member-docs')
    and (select private.is_club_member())
  );

create policy "Admins can upload private club files"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id in ('newsletters', 'member-docs')
    and (select private.is_admin())
  );

create policy "Admins can update private club files"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id in ('newsletters', 'member-docs')
    and (select private.is_admin())
  )
  with check (
    bucket_id in ('newsletters', 'member-docs')
    and (select private.is_admin())
  );

create policy "Admins can delete private club files"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id in ('newsletters', 'member-docs')
    and (select private.is_admin())
  );

-- =============================================================================
-- 6. FACTUAL SEED DATA (2027 2nd Saturdays excl. July/Aug; [TBD] where unconfirmed)
-- =============================================================================

-- 2027 Regular Meetings: Second Saturday of every month, Sept–June (July/Aug summer break)
insert into public.meetings (meeting_date, start_time, title, speaker_name, speaker_topic, location_name, location_address, notes)
values
  ('2027-01-09', '2:00 PM CST', 'January Regular Meeting', '[TBD]', '[TBD]', 'Winnipeg Royal Canadian Mint', '520 Lagimodiere Blvd, Winnipeg, MB R2J 3E7', 'Members and guests welcome. Annual membership renewals due January 1.'),
  ('2027-02-13', '2:00 PM CST', 'February Regular Meeting', '[TBD]', '[TBD]', 'Winnipeg Royal Canadian Mint', '520 Lagimodiere Blvd, Winnipeg, MB R2J 3E7', 'Members and guests welcome.'),
  ('2027-03-13', '2:00 PM CST', 'March Regular Meeting', '[TBD]', '[TBD]', 'Winnipeg Royal Canadian Mint', '520 Lagimodiere Blvd, Winnipeg, MB R2J 3E7', 'Members and guests welcome.'),
  ('2027-04-10', '2:00 PM CDT', 'April Regular Meeting', '[TBD]', '[TBD]', 'Winnipeg Royal Canadian Mint', '520 Lagimodiere Blvd, Winnipeg, MB R2J 3E7', 'Members and guests welcome.'),
  ('2027-05-08', '2:00 PM CDT', 'May Regular Meeting', '[TBD]', '[TBD]', 'Winnipeg Royal Canadian Mint', '520 Lagimodiere Blvd, Winnipeg, MB R2J 3E7', 'Members and guests welcome.'),
  ('2027-06-12', '2:00 PM CDT', 'June Regular Meeting', '[TBD]', '[TBD]', 'Winnipeg Royal Canadian Mint', '520 Lagimodiere Blvd, Winnipeg, MB R2J 3E7', 'Final regular meeting before the July & August summer break.'),
  ('2027-09-11', '2:00 PM CDT', 'September Regular Meeting', '[TBD]', '[TBD]', 'Winnipeg Royal Canadian Mint', '520 Lagimodiere Blvd, Winnipeg, MB R2J 3E7', 'Meetings resume following the summer break. Members and guests welcome.'),
  ('2027-10-09', '2:00 PM CDT', 'October Regular Meeting', '[TBD]', '[TBD]', 'Winnipeg Royal Canadian Mint', '520 Lagimodiere Blvd, Winnipeg, MB R2J 3E7', 'Members and guests welcome. New memberships after Sept 30 include the following year.'),
  ('2027-11-13', '2:00 PM CST', 'November Regular Meeting', '[TBD]', '[TBD]', 'Winnipeg Royal Canadian Mint', '520 Lagimodiere Blvd, Winnipeg, MB R2J 3E7', 'Members and guests welcome.'),
  ('2027-12-11', '2:00 PM CST', 'December Regular Meeting', '[TBD]', '[TBD]', 'Winnipeg Royal Canadian Mint', '520 Lagimodiere Blvd, Winnipeg, MB R2J 3E7', 'Members and guests welcome.');

-- Annual Coin Show (Dates & dealer details marked [TBD] until finalized by Executive)
insert into public.events (title, event_type, date_label, start_date, end_date, hours_summary, venue_name, venue_address, admission_info, dealer_info, description, is_featured, is_published)
values (
  'Annual Fall Coin, Stamp & Collectible Show',
  'coin_show',
  '[TBD — 2027 Dates Not Yet Set]',
  null,
  null,
  '[TBD] (Typical hours: Sat 10:00 AM – 5:00 PM, Sun 10:00 AM – 4:00 PM)',
  'West St. Paul Access Recreation Centre',
  '48 Holland Rd, Rural Municipality of West St. Paul, MB',
  '[TBD] (2026 admission was $5 CAD)',
  '[TBD] — Dealer table pricing, setup hours, and bourse inquiries will be posted once confirmed. Contact president@manitobacoinclub.org for early inquiries.',
  'Manitoba Coin Club''s flagship weekend bourse featuring Canadian and world coins, banknotes, stamps, tokens, medals, and collectibles from regional dealers.',
  true,
  true
);

-- Initial Factual Public Announcement
insert into public.announcements (title, body, audience, is_pinned, is_published)
values (
  '2027 Monthly Meeting Schedule',
  'Regular Manitoba Coin Club meetings are held in person on the second Saturday of each month at 2:00 PM at the Winnipeg Royal Canadian Mint (520 Lagimodiere Blvd), from September through June, with a summer break in July and August. Visitors and guests are always welcome.',
  'public',
  true,
  true
);

-- Initial Site Settings (Executive Board Roster marked [TBD] — editable via Admin Portal)
insert into public.site_settings (key, value)
values
  (
    'board_members',
    '[
      {"role": "President", "name": "[TBD]", "email": "president@manitobacoinclub.org"},
      {"role": "Vice-President", "name": "[TBD]", "email": ""},
      {"role": "Treasurer", "name": "[TBD]", "email": "treasurer@manitobacoinclub.org"},
      {"role": "Secretary", "name": "[TBD]", "email": ""},
      {"role": "Newsletter Editor (Bison Tales)", "name": "[TBD]", "email": ""},
      {"role": "Show / Bourse Chair", "name": "[TBD]", "email": ""},
      {"role": "Directors at Large", "name": "[TBD]", "email": ""}
    ]'::jsonb
  ),
  (
    'club_contact',
    '{
      "postal_address": "Manitoba Coin Club Inc., P.O. Box 321, Main Post Office, Winnipeg, MB R3C 2H6, Canada",
      "president_email": "president@manitobacoinclub.org",
      "treasurer_email": "treasurer@manitobacoinclub.org",
      "webmaster_email": "webmaster@manitobacoinclub.org"
    }'::jsonb
  )
on conflict (key) do update set value = excluded.value;
