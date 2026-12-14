-- Manitoba Coin Club Incorporated (MCC)
-- Individual Member Accounts (username + approval) and Moderated Community Bulletin Board
-- Postgres 17 / Supabase

-- =============================================================================
-- 1. MEMBER PROFILES (Individual Member Accounts)
-- =============================================================================
create table if not exists public.member_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  display_name text not null check (char_length(trim(display_name)) between 2 and 80),
  contact_email text check (contact_email is null or char_length(trim(contact_email)) <= 200),
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended')),
  approved_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists member_profiles_username_lower_uidx
  on public.member_profiles (lower(username));

create index if not exists member_profiles_status_idx
  on public.member_profiles (status, created_at desc);

create index if not exists member_profiles_approved_by_idx
  on public.member_profiles (approved_by);

drop trigger if exists member_profiles_set_updated_at on public.member_profiles;
create trigger member_profiles_set_updated_at
  before update on public.member_profiles
  for each row execute function private.set_updated_at();

-- Backfill existing admin(s) as active profiles
insert into public.member_profiles (user_id, username, display_name, contact_email, status, approved_at)
select
  ur.user_id,
  case
    when lower(coalesce(u.email, '')) = 'coins@jacksongordon.ca' then 'admin'
    else left(regexp_replace(lower(split_part(coalesce(u.email, ur.user_id::text), '@', 1)), '[^a-z0-9._-]', '', 'g'), 24) || '_adm'
  end,
  coalesce(nullif(trim(ur.display_name), ''), 'Executive Admin'),
  u.email,
  'active',
  now()
from public.user_roles ur
join auth.users u on u.id = ur.user_id
where ur.role = 'admin'
on conflict (user_id) do nothing;

-- Backfill any legacy shared member account as suspended so individual member accounts take over cleanly
insert into public.member_profiles (user_id, username, display_name, contact_email, status, admin_notes)
select
  ur.user_id,
  'legacy-shared-member',
  coalesce(nullif(trim(ur.display_name), ''), 'Legacy Shared Member Account'),
  u.email,
  'suspended',
  'Legacy shared member login — replaced by individual member accounts. Safe to delete from Admin > Members.'
from public.user_roles ur
join auth.users u on u.id = ur.user_id
where ur.role = 'member'
on conflict (user_id) do nothing;

-- Privileges & RLS for member_profiles (users can read only their own profile; admins manage all)
revoke all on public.member_profiles from anon, authenticated;
grant select, insert, update, delete on public.member_profiles to authenticated;

alter table public.member_profiles enable row level security;

drop policy if exists "member_profiles_select_self_or_admin" on public.member_profiles;
create policy "member_profiles_select_self_or_admin"
  on public.member_profiles
  for select
  to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists "member_profiles_admin_insert" on public.member_profiles;
create policy "member_profiles_admin_insert"
  on public.member_profiles
  for insert
  to authenticated
  with check ((select private.is_admin()));

drop policy if exists "member_profiles_admin_update" on public.member_profiles;
create policy "member_profiles_admin_update"
  on public.member_profiles
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "member_profiles_admin_delete" on public.member_profiles;
create policy "member_profiles_admin_delete"
  on public.member_profiles
  for delete
  to authenticated
  using ((select private.is_admin()));

-- =============================================================================
-- 2. UPDATE private.is_club_member() TO REQUIRE ACTIVE APPROVED PROFILE
-- =============================================================================
create or replace function private.is_club_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and (
        ur.role = 'admin'
        or (
          ur.role = 'member'
          and exists (
            select 1
            from public.member_profiles mp
            where mp.user_id = ur.user_id
              and mp.status = 'active'
          )
        )
      )
  );
$$;

revoke all on function private.is_club_member() from public;
grant execute on function private.is_club_member() to authenticated;

-- =============================================================================
-- 3. COMMUNITY BULLETIN BOARD TABLE, TRIGGERS, QUOTA & RLS
-- =============================================================================
create table if not exists public.bulletin_posts (
  id bigint generated always as identity primary key,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_username text not null,
  author_display_name text not null,
  category text not null check (category in ('looking_for', 'for_sale', 'story')),
  title text not null check (char_length(trim(title)) between 3 and 140),
  body text not null check (char_length(trim(body)) between 10 and 4000),
  price_label text check (price_label is null or char_length(trim(price_label)) <= 60),
  contact_info text not null check (char_length(trim(contact_info)) between 3 and 200),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 3),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired')),
  duration_days integer not null default 14 check (duration_days between 1 and 365),
  approved_at timestamptz,
  expires_at timestamptz,
  moderated_by uuid references auth.users(id) on delete set null,
  moderation_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bulletin_posts_status_expires_idx
  on public.bulletin_posts (status, expires_at desc, approved_at desc);

create index if not exists bulletin_posts_author_created_idx
  on public.bulletin_posts (author_id, created_at desc);

create index if not exists bulletin_posts_moderated_by_idx
  on public.bulletin_posts (moderated_by);

drop trigger if exists bulletin_posts_set_updated_at on public.bulletin_posts;
create trigger bulletin_posts_set_updated_at
  before update on public.bulletin_posts
  for each row execute function private.set_updated_at();

-- Server-side trigger enforcing:
--   1. Only active approved members (or admins) can post
--   2. Max 3 posts per rolling 7-day period per member (admins exempt)
--   3. Non-admin posts always start as 'pending' with 14-day default duration
--   4. Author username/display name populated from member_profiles (unspoofable)
--   5. Member photo paths must belong to their own <user_id>/ folder
create or replace function private.enforce_bulletin_post_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := private.is_admin();
  v_recent_count integer := 0;
  v_username text;
  v_display_name text;
  v_path text;
begin
  if v_uid is null then
    raise exception 'Authentication required to submit a bulletin board post.'
      using errcode = '42501';
  end if;

  if not v_is_admin then
    if not private.is_club_member() then
      raise exception 'Only approved Manitoba Coin Club members can submit bulletin board posts.'
        using errcode = '42501';
    end if;

    new.author_id := v_uid;

    select count(*)::integer into v_recent_count
    from public.bulletin_posts
    where author_id = v_uid
      and created_at >= now() - interval '7 days';

    if v_recent_count >= 3 then
      raise exception 'Weekly limit reached: members may submit up to 3 bulletin board posts per 7-day period.'
        using errcode = 'P0001';
    end if;

    new.status := 'pending';
    new.duration_days := 14;
    new.approved_at := null;
    new.expires_at := null;
    new.moderated_by := null;
    new.moderation_notes := null;

    if new.photo_paths is not null then
      foreach v_path in array new.photo_paths loop
        if left(v_path, length(v_uid::text) + 1) <> (v_uid::text || '/') then
          raise exception 'Invalid photo attachment path.'
            using errcode = '42501';
        end if;
      end loop;
    end if;
  else
    new.author_id := coalesce(new.author_id, v_uid);
    new.duration_days := coalesce(new.duration_days, 14);
    if new.status = 'approved' then
      new.approved_at := coalesce(new.approved_at, now());
      new.expires_at := coalesce(new.expires_at, new.approved_at + make_interval(days => new.duration_days));
      new.moderated_by := coalesce(new.moderated_by, v_uid);
    end if;
  end if;

  select mp.username, mp.display_name
    into v_username, v_display_name
  from public.member_profiles mp
  where mp.user_id = new.author_id;

  new.author_username := coalesce(v_username, case when v_is_admin then 'admin' else 'member' end);
  new.author_display_name := coalesce(v_display_name, case when v_is_admin then 'Executive Admin' else 'MCC Member' end);
  new.title := trim(new.title);
  new.body := trim(new.body);
  new.contact_info := trim(new.contact_info);
  new.price_label := nullif(trim(coalesce(new.price_label, '')), '');

  return new;
end;
$$;

revoke all on function private.enforce_bulletin_post_insert() from public;

drop trigger if exists bulletin_posts_enforce_insert on public.bulletin_posts;
create trigger bulletin_posts_enforce_insert
  before insert on public.bulletin_posts
  for each row execute function private.enforce_bulletin_post_insert();

-- Member-facing helper RPC: remaining weekly bulletin quota
create or replace function public.get_my_bulletin_quota()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_admin boolean := private.is_admin();
  v_used integer := 0;
  v_next_slot timestamptz := null;
begin
  if v_uid is null then
    return jsonb_build_object(
      'is_admin', false,
      'limit_per_week', 3,
      'used_last_7_days', 0,
      'remaining', 0,
      'next_slot_at', null
    );
  end if;

  select count(*)::integer
    into v_used
  from public.bulletin_posts
  where author_id = v_uid
    and created_at >= now() - interval '7 days';

  if not v_is_admin and v_used >= 3 then
    select min(recent.created_at) + interval '7 days'
      into v_next_slot
    from (
      select created_at
      from public.bulletin_posts
      where author_id = v_uid
        and created_at >= now() - interval '7 days'
      order by created_at desc
      limit 3
    ) recent;
  end if;

  return jsonb_build_object(
    'is_admin', v_is_admin,
    'limit_per_week', 3,
    'used_last_7_days', v_used,
    'remaining', case when v_is_admin then 999 else greatest(0, 3 - v_used) end,
    'next_slot_at', v_next_slot
  );
end;
$$;

revoke all on function public.get_my_bulletin_quota() from public;
grant execute on function public.get_my_bulletin_quota() to authenticated;

-- Member-facing helper RPC: close / withdraw own bulletin post without resetting weekly quota
create or replace function public.close_my_bulletin_post(target_post_id bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_updated integer := 0;
begin
  if v_uid is null or not private.is_club_member() then
    raise exception 'Only approved members can close their own bulletin posts.'
      using errcode = '42501';
  end if;

  update public.bulletin_posts
  set
    status = 'expired',
    expires_at = now()
  where id = target_post_id
    and author_id = v_uid
    and status in ('pending', 'approved');

  get diagnostics v_updated = row_count;
  return v_updated > 0;
end;
$$;

revoke all on function public.close_my_bulletin_post(bigint) from public;
grant execute on function public.close_my_bulletin_post(bigint) to authenticated;

-- Privileges & RLS for bulletin_posts
revoke all on public.bulletin_posts from anon, authenticated;
grant select, insert, update, delete on public.bulletin_posts to authenticated;

alter table public.bulletin_posts enable row level security;

drop policy if exists "bulletin_posts_select_members_and_admins" on public.bulletin_posts;
create policy "bulletin_posts_select_members_and_admins"
  on public.bulletin_posts
  for select
  to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.is_club_member())
      and (
        author_id = (select auth.uid())
        or (status = 'approved' and (expires_at is null or expires_at > now()))
      )
    )
  );

drop policy if exists "bulletin_posts_insert_members_and_admins" on public.bulletin_posts;
create policy "bulletin_posts_insert_members_and_admins"
  on public.bulletin_posts
  for insert
  to authenticated
  with check (
    (select private.is_admin())
    or (
      (select private.is_club_member())
      and author_id = (select auth.uid())
      and status = 'pending'
    )
  );

drop policy if exists "bulletin_posts_admin_update" on public.bulletin_posts;
create policy "bulletin_posts_admin_update"
  on public.bulletin_posts
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "bulletin_posts_admin_delete" on public.bulletin_posts;
create policy "bulletin_posts_admin_delete"
  on public.bulletin_posts
  for delete
  to authenticated
  using ((select private.is_admin()));

-- =============================================================================
-- 4. PRIVATE STORAGE BUCKET FOR BULLETIN BOARD COIN PHOTOS
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'bulletin-photos',
  'bulletin-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "bulletin_photos_member_read" on storage.objects;
create policy "bulletin_photos_member_read"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'bulletin-photos'
    and (select private.is_club_member())
  );

drop policy if exists "bulletin_photos_member_upload" on storage.objects;
create policy "bulletin_photos_member_upload"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'bulletin-photos'
    and (select private.is_club_member())
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "bulletin_photos_admin_or_owner_delete" on storage.objects;
create policy "bulletin_photos_admin_or_owner_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'bulletin-photos'
    and (
      (select private.is_admin())
      or (
        (select private.is_club_member())
        and (storage.foldername(name))[1] = (select auth.uid())::text
      )
    )
  );
