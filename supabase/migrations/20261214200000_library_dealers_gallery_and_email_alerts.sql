-- Manitoba Coin Club Incorporated (MCC)
-- Features: Club Reference Library + Borrow Requests, Annual Coin Show Dealers,
-- Public Photo Gallery, Dealer Table Inquiry Type, and Automated Email Alert Settings/Logs
-- Postgres 17 / Supabase

-- =============================================================================
-- 1. EXPAND public.inquiries TO INCLUDE 'dealer_table' TOPIC
-- =============================================================================
alter table public.inquiries
  drop constraint if exists inquiries_inquiry_type_check;

alter table public.inquiries
  add constraint inquiries_inquiry_type_check
  check (inquiry_type in ('general', 'membership', 'coin_show', 'dealer_table', 'appraisal', 'other'));

-- =============================================================================
-- 2. CLUB REFERENCE LIBRARY & BORROW REQUESTS (MEMBERS-ONLY)
-- =============================================================================
create table if not exists public.library_books (
  id bigint generated always as identity primary key,
  title text not null check (char_length(trim(title)) between 2 and 200),
  author text check (author is null or char_length(trim(author)) <= 140),
  category text not null default 'Canadian Coins' check (
    category in (
      'Canadian Coins',
      'Banknotes',
      'Tokens & Medals',
      'World & Ancient',
      'Grading & Reference',
      'Club History & Other'
    )
  ),
  edition_year text check (edition_year is null or char_length(trim(edition_year)) <= 60),
  call_number text check (call_number is null or char_length(trim(call_number)) <= 40),
  notes text check (notes is null or char_length(trim(notes)) <= 1000),
  status text not null default 'available' check (
    status in ('available', 'reserved', 'checked_out', 'reference_only')
  ),
  checked_out_to_user_id uuid references auth.users(id) on delete set null,
  checked_out_to_name text check (checked_out_to_name is null or char_length(trim(checked_out_to_name)) <= 100),
  due_back_label text check (due_back_label is null or char_length(trim(due_back_label)) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists library_books_category_title_idx
  on public.library_books (category, title);

create index if not exists library_books_status_idx
  on public.library_books (status);

create index if not exists library_books_checked_out_user_idx
  on public.library_books (checked_out_to_user_id);

drop trigger if exists library_books_set_updated_at on public.library_books;
create trigger library_books_set_updated_at
  before update on public.library_books
  for each row execute function private.set_updated_at();

revoke all on public.library_books from anon, authenticated;
grant select, insert, update, delete on public.library_books to authenticated;
grant select, insert, update, delete on public.library_books to service_role;

alter table public.library_books enable row level security;

drop policy if exists "library_books_member_select" on public.library_books;
create policy "library_books_member_select"
  on public.library_books
  for select
  to authenticated
  using ((select private.is_club_member()));

drop policy if exists "library_books_admin_insert" on public.library_books;
create policy "library_books_admin_insert"
  on public.library_books
  for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "library_books_admin_update" on public.library_books;
create policy "library_books_admin_update"
  on public.library_books
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "library_books_admin_delete" on public.library_books;
create policy "library_books_admin_delete"
  on public.library_books
  for delete
  to authenticated
  using ((select private.is_admin()));

create table if not exists public.library_requests (
  id bigint generated always as identity primary key,
  book_id bigint not null references public.library_books(id) on delete cascade,
  requester_id uuid not null references auth.users(id) on delete cascade,
  requester_username text not null,
  requester_display_name text not null,
  target_meeting_label text check (target_meeting_label is null or char_length(trim(target_meeting_label)) <= 100),
  member_note text check (member_note is null or char_length(trim(member_note)) <= 500),
  status text not null default 'requested' check (
    status in ('requested', 'packed', 'checked_out', 'returned', 'cancelled')
  ),
  admin_notes text check (admin_notes is null or char_length(trim(admin_notes)) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists library_requests_book_idx
  on public.library_requests (book_id);

create index if not exists library_requests_requester_idx
  on public.library_requests (requester_id, created_at desc);

create index if not exists library_requests_status_idx
  on public.library_requests (status, created_at desc);

drop trigger if exists library_requests_set_updated_at on public.library_requests;
create trigger library_requests_set_updated_at
  before update on public.library_requests
  for each row execute function private.set_updated_at();

create or replace function private.enforce_library_request_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := private.is_admin();
  v_username text;
  v_display_name text;
  v_book_status text;
  v_dup_count integer := 0;
begin
  if v_uid is null or not private.is_club_member() then
    raise exception 'Only approved Manitoba Coin Club members can request library books.'
      using errcode = '42501';
  end if;

  if not v_is_admin then
    new.requester_id := v_uid;
    new.status := 'requested';
    new.admin_notes := null;
  else
    new.requester_id := coalesce(new.requester_id, v_uid);
  end if;

  select lb.status into v_book_status
  from public.library_books lb
  where lb.id = new.book_id;

  if v_book_status is null then
    raise exception 'Selected library book was not found.' using errcode = 'P0001';
  end if;

  if v_book_status = 'reference_only' then
    raise exception 'This volume is marked in-library reference only and cannot be borrowed.'
      using errcode = 'P0001';
  end if;

  select count(*)::integer into v_dup_count
  from public.library_requests lr
  where lr.book_id = new.book_id
    and lr.requester_id = new.requester_id
    and lr.status in ('requested', 'packed', 'checked_out');

  if v_dup_count > 0 then
    raise exception 'You already have an active request or checkout for this book.'
      using errcode = 'P0001';
  end if;

  select mp.username, mp.display_name
    into v_username, v_display_name
  from public.member_profiles mp
  where mp.user_id = new.requester_id;

  new.requester_username := coalesce(v_username, case when v_is_admin then 'admin' else 'member' end);
  new.requester_display_name := coalesce(v_display_name, case when v_is_admin then 'Executive Admin' else 'MCC Member' end);
  new.target_meeting_label := nullif(trim(coalesce(new.target_meeting_label, '')), '');
  new.member_note := nullif(trim(coalesce(new.member_note, '')), '');

  return new;
end;
$$;

revoke all on function private.enforce_library_request_insert() from public;

drop trigger if exists library_requests_enforce_insert on public.library_requests;
create trigger library_requests_enforce_insert
  before insert on public.library_requests
  for each row execute function private.enforce_library_request_insert();

create or replace function private.enforce_library_request_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_admin() then
    return new;
  end if;

  if old.requester_id <> auth.uid() or old.status <> 'requested' or new.status <> 'cancelled' then
    raise exception 'Members may only cancel their own pending borrow requests.'
      using errcode = '42501';
  end if;

  new.book_id := old.book_id;
  new.requester_id := old.requester_id;
  new.requester_username := old.requester_username;
  new.requester_display_name := old.requester_display_name;
  new.target_meeting_label := old.target_meeting_label;
  new.member_note := old.member_note;
  new.admin_notes := old.admin_notes;
  new.created_at := old.created_at;

  return new;
end;
$$;

revoke all on function private.enforce_library_request_update() from public;

drop trigger if exists library_requests_enforce_update on public.library_requests;
create trigger library_requests_enforce_update
  before update on public.library_requests
  for each row execute function private.enforce_library_request_update();

revoke all on public.library_requests from anon, authenticated;
grant select, insert, update, delete on public.library_requests to authenticated;
grant select, insert, update, delete on public.library_requests to service_role;

alter table public.library_requests enable row level security;

drop policy if exists "library_requests_select_owner_or_admin" on public.library_requests;
create policy "library_requests_select_owner_or_admin"
  on public.library_requests
  for select
  to authenticated
  using (
    (select private.is_admin())
    or ((select private.is_club_member()) and requester_id = (select auth.uid()))
  );

drop policy if exists "library_requests_member_insert" on public.library_requests;
create policy "library_requests_member_insert"
  on public.library_requests
  for insert
  to authenticated
  with check (
    (select private.is_club_member())
    and requester_id = (select auth.uid())
    and status = 'requested'
  );

drop policy if exists "library_requests_update_admin_or_owner_cancel" on public.library_requests;
create policy "library_requests_update_admin_or_owner_cancel"
  on public.library_requests
  for update
  to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.is_club_member())
      and requester_id = (select auth.uid())
      and status = 'requested'
    )
  )
  with check (
    (select private.is_admin())
    or (
      (select private.is_club_member())
      and requester_id = (select auth.uid())
      and status = 'cancelled'
    )
  );

drop policy if exists "library_requests_admin_delete" on public.library_requests;
create policy "library_requests_admin_delete"
  on public.library_requests
  for delete
  to authenticated
  using ((select private.is_admin()));

-- =============================================================================
-- 3. ANNUAL COIN SHOW DEALER DIRECTORY (PUBLIC READ, ADMIN MANAGE)
-- =============================================================================
create table if not exists public.show_dealers (
  id bigint generated always as identity primary key,
  event_id bigint references public.events(id) on delete set null,
  dealer_name text not null check (char_length(trim(dealer_name)) between 2 and 140),
  table_label text check (table_label is null or char_length(trim(table_label)) <= 40),
  specialties text not null check (char_length(trim(specialties)) between 2 and 300),
  location_origin text check (location_origin is null or char_length(trim(location_origin)) <= 80),
  website_or_contact text check (website_or_contact is null or char_length(trim(website_or_contact)) <= 240),
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists show_dealers_event_idx
  on public.show_dealers (event_id);

create index if not exists show_dealers_published_sort_idx
  on public.show_dealers (is_published, sort_order, dealer_name);

drop trigger if exists show_dealers_set_updated_at on public.show_dealers;
create trigger show_dealers_set_updated_at
  before update on public.show_dealers
  for each row execute function private.set_updated_at();

revoke all on public.show_dealers from anon, authenticated;
grant select on public.show_dealers to anon;
grant select, insert, update, delete on public.show_dealers to authenticated;
grant select, insert, update, delete on public.show_dealers to service_role;

alter table public.show_dealers enable row level security;

drop policy if exists "show_dealers_public_select" on public.show_dealers;
create policy "show_dealers_public_select"
  on public.show_dealers
  for select
  to anon, authenticated
  using (is_published = true or (select private.is_admin()));

drop policy if exists "show_dealers_admin_insert" on public.show_dealers;
create policy "show_dealers_admin_insert"
  on public.show_dealers
  for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "show_dealers_admin_update" on public.show_dealers;
create policy "show_dealers_admin_update"
  on public.show_dealers
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "show_dealers_admin_delete" on public.show_dealers;
create policy "show_dealers_admin_delete"
  on public.show_dealers
  for delete
  to authenticated
  using ((select private.is_admin()));

-- =============================================================================
-- 4. PUBLIC CLUB PHOTO GALLERY (EXHIBITS, AWARDS, COIN SHOWS)
-- =============================================================================
create table if not exists public.gallery_photos (
  id bigint generated always as identity primary key,
  title text not null check (char_length(trim(title)) between 2 and 140),
  category text not null default 'Coin Show' check (
    category in (
      'Coin Show',
      'Exhibits & Displays',
      'Meetings & Speakers',
      'Awards & Recognition',
      'Youth & Community'
    )
  ),
  caption text check (caption is null or char_length(trim(caption)) <= 600),
  photo_date_label text check (photo_date_label is null or char_length(trim(photo_date_label)) <= 60),
  photographer_credit text check (photographer_credit is null or char_length(trim(photographer_credit)) <= 100),
  image_url text not null,
  storage_path text,
  sort_order integer not null default 0,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists gallery_photos_published_sort_idx
  on public.gallery_photos (is_published, sort_order, created_at desc);

drop trigger if exists gallery_photos_set_updated_at on public.gallery_photos;
create trigger gallery_photos_set_updated_at
  before update on public.gallery_photos
  for each row execute function private.set_updated_at();

revoke all on public.gallery_photos from anon, authenticated;
grant select on public.gallery_photos to anon;
grant select, insert, update, delete on public.gallery_photos to authenticated;
grant select, insert, update, delete on public.gallery_photos to service_role;

alter table public.gallery_photos enable row level security;

drop policy if exists "gallery_photos_public_select" on public.gallery_photos;
create policy "gallery_photos_public_select"
  on public.gallery_photos
  for select
  to anon, authenticated
  using (is_published = true or (select private.is_admin()));

drop policy if exists "gallery_photos_admin_insert" on public.gallery_photos;
create policy "gallery_photos_admin_insert"
  on public.gallery_photos
  for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "gallery_photos_admin_update" on public.gallery_photos;
create policy "gallery_photos_admin_update"
  on public.gallery_photos
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "gallery_photos_admin_delete" on public.gallery_photos;
create policy "gallery_photos_admin_delete"
  on public.gallery_photos
  for delete
  to authenticated
  using ((select private.is_admin()));

-- =============================================================================
-- 5. AUTOMATED EMAIL ALERT SETTINGS & DELIVERY AUDIT LOG (ADMIN-ONLY)
-- =============================================================================
create table if not exists public.email_alert_settings (
  id integer primary key default 1 check (id = 1),
  admin_alert_email text not null default 'coins@jacksongordon.ca',
  notify_admin_on_inquiry boolean not null default true,
  notify_admin_on_signup boolean not null default true,
  notify_admin_on_bulletin boolean not null default true,
  notify_admin_on_library_request boolean not null default true,
  notify_member_on_approval boolean not null default true,
  notify_member_on_bulletin_decision boolean not null default true,
  enable_dec_renewal_reminders boolean not null default true,
  updated_at timestamptz not null default now()
);

drop trigger if exists email_alert_settings_set_updated_at on public.email_alert_settings;
create trigger email_alert_settings_set_updated_at
  before update on public.email_alert_settings
  for each row execute function private.set_updated_at();

insert into public.email_alert_settings (id, admin_alert_email)
values (1, 'coins@jacksongordon.ca')
on conflict (id) do nothing;

revoke all on public.email_alert_settings from anon, authenticated;
grant select, insert, update on public.email_alert_settings to authenticated;
grant select, insert, update, delete on public.email_alert_settings to service_role;

alter table public.email_alert_settings enable row level security;

drop policy if exists "email_alert_settings_admin_all" on public.email_alert_settings;
create policy "email_alert_settings_admin_all"
  on public.email_alert_settings
  for all
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create table if not exists public.email_notifications_log (
  id bigint generated always as identity primary key,
  event_type text not null,
  recipient_email text not null,
  subject text not null,
  status text not null check (status in ('sent', 'queued_no_provider', 'failed')),
  provider_message_id text,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists email_notifications_log_created_idx
  on public.email_notifications_log (created_at desc);

revoke all on public.email_notifications_log from anon, authenticated;
grant select, delete on public.email_notifications_log to authenticated;
grant select, insert, update, delete on public.email_notifications_log to service_role;

alter table public.email_notifications_log enable row level security;

drop policy if exists "email_notifications_log_admin_select" on public.email_notifications_log;
create policy "email_notifications_log_admin_select"
  on public.email_notifications_log
  for select
  to authenticated
  using ((select private.is_admin()));

drop policy if exists "email_notifications_log_admin_delete" on public.email_notifications_log;
create policy "email_notifications_log_admin_delete"
  on public.email_notifications_log
  for delete
  to authenticated
  using ((select private.is_admin()));

grant usage, select on all sequences in schema public to service_role;
