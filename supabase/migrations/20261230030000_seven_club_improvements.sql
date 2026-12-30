-- =============================================================================
-- Manitoba Coin Club — 7 Selected Improvements Migration
-- #1 Self-Service Password Reset (password_reset_codes)
-- #3 Member Email Broadcast Opt-In (member_profiles.email_broadcast_opt_in)
-- #6 Digital Wallet Membership Card (member_profiles.member_number)
-- #8 Officer Role Scopes (admin, treasurer, librarian, editor) + Audit Log
-- #10 Online Membership Applications & Renewals (membership_applications)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Expand user_roles check constraint for Officer Role Scopes (#8)
-- -----------------------------------------------------------------------------
alter table public.user_roles
  drop constraint if exists user_roles_role_check;

alter table public.user_roles
  add constraint user_roles_role_check
  check (role = any (array['member'::text, 'admin'::text, 'treasurer'::text, 'librarian'::text, 'editor'::text]));

-- -----------------------------------------------------------------------------
-- 2. Scoped role helper functions in private schema (#8)
-- -----------------------------------------------------------------------------
create or replace function private.has_role(p_roles text[])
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
      and role = any(p_roles)
  );
$$;

create or replace function private.is_officer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(array['admin'::text, 'treasurer'::text, 'librarian'::text, 'editor'::text]);
$$;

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
    from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and (
        ur.role = any (array['admin'::text, 'treasurer'::text, 'librarian'::text, 'editor'::text])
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

revoke all on function private.has_role(text[]) from public, anon;
revoke all on function private.is_officer() from public, anon;
grant execute on function private.has_role(text[]) to authenticated, service_role;
grant execute on function private.is_officer() to authenticated, service_role;

-- Exclude all officer roles from Jan 1 unpaid auto-suspension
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
          and ur.role = any (array['admin'::text, 'treasurer'::text, 'librarian'::text, 'editor'::text])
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

-- -----------------------------------------------------------------------------
-- 3. Update trigger functions for scoped officers (editor & librarian)
-- -----------------------------------------------------------------------------
create or replace function private.enforce_bulletin_post_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_mod boolean := private.has_role(array['admin'::text, 'editor'::text]);
  v_recent_count integer := 0;
  v_username text;
  v_display_name text;
  v_path text;
begin
  if v_uid is null then
    raise exception 'Authentication required to submit a bulletin board post.'
      using errcode = '42501';
  end if;

  if not v_is_mod then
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

  new.author_username := coalesce(v_username, case when v_is_mod then 'admin' else 'member' end);
  new.author_display_name := coalesce(v_display_name, case when v_is_mod then 'Executive Admin' else 'MCC Member' end);
  new.title := trim(new.title);
  new.body := trim(new.body);
  new.contact_info := trim(new.contact_info);
  new.price_label := nullif(trim(coalesce(new.price_label, '')), '');

  return new;
end;
$$;

create or replace function private.enforce_bulletin_post_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.has_role(array['admin'::text, 'editor'::text]) then
    return new;
  end if;

  if old.author_id <> auth.uid() then
    raise exception 'You may only close your own bulletin board posts.'
      using errcode = '42501';
  end if;

  if old.status not in ('pending', 'approved') or new.status <> 'expired' then
    raise exception 'Members may only close their own active or pending bulletin posts.'
      using errcode = '42501';
  end if;

  new.author_id := old.author_id;
  new.author_username := old.author_username;
  new.author_display_name := old.author_display_name;
  new.category := old.category;
  new.title := old.title;
  new.body := old.body;
  new.price_label := old.price_label;
  new.contact_info := old.contact_info;
  new.photo_paths := old.photo_paths;
  new.duration_days := old.duration_days;
  new.approved_at := old.approved_at;
  new.moderated_by := old.moderated_by;
  new.moderation_notes := old.moderation_notes;
  new.created_at := old.created_at;
  new.expires_at := now();

  return new;
end;
$$;

create or replace function private.enforce_library_request_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_lib boolean := private.has_role(array['admin'::text, 'librarian'::text]);
  v_username text;
  v_display_name text;
  v_book_status text;
  v_dup_count integer := 0;
begin
  if v_uid is null or not private.is_club_member() then
    raise exception 'Only approved Manitoba Coin Club members can request library books.'
      using errcode = '42501';
  end if;

  if not v_is_lib then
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

  new.requester_username := coalesce(v_username, case when v_is_lib then 'librarian' else 'member' end);
  new.requester_display_name := coalesce(v_display_name, case when v_is_lib then 'Club Librarian' else 'MCC Member' end);
  new.target_meeting_label := nullif(trim(coalesce(new.target_meeting_label, '')), '');
  new.member_note := nullif(trim(coalesce(new.member_note, '')), '');

  return new;
end;
$$;

create or replace function private.enforce_library_request_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.has_role(array['admin'::text, 'librarian'::text]) then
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

create or replace function private.enforce_library_suggestion_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_is_lib boolean := private.has_role(array['admin'::text, 'librarian'::text]);
  v_username text;
  v_display_name text;
  v_recent_count integer := 0;
begin
  if v_uid is null or not private.is_club_member() then
    raise exception 'Only approved Manitoba Coin Club members can suggest library books.'
      using errcode = '42501';
  end if;

  if not v_is_lib then
    new.suggested_by := v_uid;
    new.status := 'suggested';
    new.admin_notes := null;

    select count(*)::integer into v_recent_count
    from public.library_book_suggestions s
    where s.suggested_by = v_uid
      and s.created_at >= now() - interval '7 days';

    if v_recent_count >= 5 then
      raise exception 'You can submit up to 5 library book suggestions per week.'
        using errcode = 'P0001';
    end if;
  else
    new.suggested_by := coalesce(new.suggested_by, v_uid);
  end if;

  select mp.username, mp.display_name
    into v_username, v_display_name
  from public.member_profiles mp
  where mp.user_id = new.suggested_by;

  new.suggester_username := coalesce(v_username, case when v_is_lib then 'librarian' else 'member' end);
  new.suggester_display_name := coalesce(v_display_name, case when v_is_lib then 'Club Librarian' else 'MCC Member' end);
  new.title := trim(new.title);
  new.author := nullif(trim(coalesce(new.author, '')), '');
  new.edition_year := nullif(trim(coalesce(new.edition_year, '')), '');
  new.isbn := nullif(trim(coalesce(new.isbn, '')), '');
  new.reference_url := nullif(trim(coalesce(new.reference_url, '')), '');
  new.estimated_price := nullif(trim(coalesce(new.estimated_price, '')), '');
  new.reason := trim(new.reason);

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Update authenticated RLS policies for officer scopes (anon untouched!)
-- -----------------------------------------------------------------------------

-- Announcements (admin + editor)
drop policy if exists "Admins can insert announcements" on public.announcements;
drop policy if exists "Admins can update announcements" on public.announcements;
drop policy if exists "Admins can delete announcements" on public.announcements;
drop policy if exists "Authenticated members can view public and member announcements" on public.announcements;

create policy "Admins can insert announcements"
  on public.announcements for insert to authenticated
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can update announcements"
  on public.announcements for update to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])))
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can delete announcements"
  on public.announcements for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Authenticated members can view public and member announcements"
  on public.announcements for select to authenticated
  using (
    (audience = 'public' and is_published = true)
    or (audience = 'members' and is_published = true and (select private.is_club_member()))
    or (select private.has_role(array['admin'::text, 'editor'::text]))
  );

-- Newsletters (admin + editor)
drop policy if exists "Admins can insert newsletters" on public.newsletters;
drop policy if exists "Admins can update newsletters" on public.newsletters;
drop policy if exists "Admins can delete newsletters" on public.newsletters;
create policy "Admins can insert newsletters"
  on public.newsletters for insert to authenticated
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can update newsletters"
  on public.newsletters for update to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])))
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can delete newsletters"
  on public.newsletters for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])));

-- Member documents (admin + editor)
drop policy if exists "Admins can insert member documents" on public.member_documents;
drop policy if exists "Admins can update member documents" on public.member_documents;
drop policy if exists "Admins can delete member documents" on public.member_documents;
create policy "Admins can insert member documents"
  on public.member_documents for insert to authenticated
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can update member documents"
  on public.member_documents for update to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])))
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can delete member documents"
  on public.member_documents for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])));

-- Bulletin posts (admin + editor)
drop policy if exists bulletin_posts_select_members_and_admins on public.bulletin_posts;
drop policy if exists bulletin_posts_insert_members_and_admins on public.bulletin_posts;
drop policy if exists bulletin_posts_update_admin_or_owner_close on public.bulletin_posts;
drop policy if exists bulletin_posts_admin_delete on public.bulletin_posts;
create policy bulletin_posts_select_members_and_admins
  on public.bulletin_posts for select to authenticated
  using (
    (select private.has_role(array['admin'::text, 'editor'::text]))
    or (
      (select private.is_club_member())
      and (
        author_id = (select auth.uid())
        or (status = 'approved' and (expires_at is null or expires_at > now()))
      )
    )
  );
create policy bulletin_posts_insert_members_and_admins
  on public.bulletin_posts for insert to authenticated
  with check (
    (select private.has_role(array['admin'::text, 'editor'::text]))
    or (
      (select private.is_club_member())
      and author_id = (select auth.uid())
      and status = 'pending'
    )
  );
create policy bulletin_posts_update_admin_or_owner_close
  on public.bulletin_posts for update to authenticated
  using (
    (select private.has_role(array['admin'::text, 'editor'::text]))
    or (
      (select private.is_club_member())
      and author_id = (select auth.uid())
      and status = any (array['pending'::text, 'approved'::text])
    )
  )
  with check (
    (select private.has_role(array['admin'::text, 'editor'::text]))
    or (
      (select private.is_club_member())
      and author_id = (select auth.uid())
      and status = 'expired'
    )
  );
create policy bulletin_posts_admin_delete
  on public.bulletin_posts for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])));

-- Gallery photos (admin + editor)
drop policy if exists "Authenticated can view published gallery photos and admins view" on public.gallery_photos;
drop policy if exists gallery_photos_admin_insert on public.gallery_photos;
drop policy if exists gallery_photos_admin_update on public.gallery_photos;
drop policy if exists gallery_photos_admin_delete on public.gallery_photos;
create policy "Authenticated can view published gallery photos and admins view"
  on public.gallery_photos for select to authenticated
  using (is_published = true or (select private.has_role(array['admin'::text, 'editor'::text])));
create policy gallery_photos_admin_insert
  on public.gallery_photos for insert to authenticated
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy gallery_photos_admin_update
  on public.gallery_photos for update to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])))
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy gallery_photos_admin_delete
  on public.gallery_photos for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])));

-- Meetings (admin + editor)
drop policy if exists "Authenticated can view published meetings and admins view all" on public.meetings;
drop policy if exists "Admins can insert meetings" on public.meetings;
drop policy if exists "Admins can update meetings" on public.meetings;
drop policy if exists "Admins can delete meetings" on public.meetings;
create policy "Authenticated can view published meetings and admins view all"
  on public.meetings for select to authenticated
  using (is_published = true or (select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can insert meetings"
  on public.meetings for insert to authenticated
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can update meetings"
  on public.meetings for update to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])))
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can delete meetings"
  on public.meetings for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])));

-- Events (admin + editor)
drop policy if exists "Authenticated can view published events and admins view all" on public.events;
drop policy if exists "Admins can insert events" on public.events;
drop policy if exists "Admins can update events" on public.events;
drop policy if exists "Admins can delete events" on public.events;
create policy "Authenticated can view published events and admins view all"
  on public.events for select to authenticated
  using (is_published = true or (select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can insert events"
  on public.events for insert to authenticated
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can update events"
  on public.events for update to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])))
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can delete events"
  on public.events for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])));

-- Show dealers (admin + editor)
drop policy if exists "Authenticated can view published dealers and admins view all" on public.show_dealers;
drop policy if exists show_dealers_admin_insert on public.show_dealers;
drop policy if exists show_dealers_admin_update on public.show_dealers;
drop policy if exists show_dealers_admin_delete on public.show_dealers;
create policy "Authenticated can view published dealers and admins view all"
  on public.show_dealers for select to authenticated
  using (is_published = true or (select private.has_role(array['admin'::text, 'editor'::text])));
create policy show_dealers_admin_insert
  on public.show_dealers for insert to authenticated
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy show_dealers_admin_update
  on public.show_dealers for update to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])))
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy show_dealers_admin_delete
  on public.show_dealers for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])));

-- Resources (admin + editor)
drop policy if exists "Authenticated can view published resources and admins view all" on public.resources;
drop policy if exists "Admins can insert resources" on public.resources;
drop policy if exists "Admins can update resources" on public.resources;
drop policy if exists "Admins can delete resources" on public.resources;
create policy "Authenticated can view published resources and admins view all"
  on public.resources for select to authenticated
  using (is_published = true or (select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can insert resources"
  on public.resources for insert to authenticated
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can update resources"
  on public.resources for update to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])))
  with check ((select private.has_role(array['admin'::text, 'editor'::text])));
create policy "Admins can delete resources"
  on public.resources for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'editor'::text])));

-- Library books (admin + librarian)
drop policy if exists library_books_admin_insert on public.library_books;
drop policy if exists library_books_admin_update on public.library_books;
drop policy if exists library_books_admin_delete on public.library_books;
create policy library_books_admin_insert
  on public.library_books for insert to authenticated
  with check ((select private.has_role(array['admin'::text, 'librarian'::text])));
create policy library_books_admin_update
  on public.library_books for update to authenticated
  using ((select private.has_role(array['admin'::text, 'librarian'::text])))
  with check ((select private.has_role(array['admin'::text, 'librarian'::text])));
create policy library_books_admin_delete
  on public.library_books for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'librarian'::text])));

-- Library requests (admin + librarian)
drop policy if exists library_requests_select_owner_or_admin on public.library_requests;
drop policy if exists library_requests_update_admin_or_owner_cancel on public.library_requests;
drop policy if exists library_requests_admin_delete on public.library_requests;
create policy library_requests_select_owner_or_admin
  on public.library_requests for select to authenticated
  using (
    (select private.has_role(array['admin'::text, 'librarian'::text]))
    or ((select private.is_club_member()) and requester_id = (select auth.uid()))
  );
create policy library_requests_update_admin_or_owner_cancel
  on public.library_requests for update to authenticated
  using (
    (select private.has_role(array['admin'::text, 'librarian'::text]))
    or ((select private.is_club_member()) and requester_id = (select auth.uid()) and status = 'requested')
  )
  with check (
    (select private.has_role(array['admin'::text, 'librarian'::text]))
    or ((select private.is_club_member()) and requester_id = (select auth.uid()) and status = 'cancelled')
  );
create policy library_requests_admin_delete
  on public.library_requests for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'librarian'::text])));

-- Library book suggestions (admin + librarian)
drop policy if exists library_book_suggestions_member_select on public.library_book_suggestions;
drop policy if exists library_book_suggestions_admin_update on public.library_book_suggestions;
drop policy if exists library_book_suggestions_delete_owner_or_admin on public.library_book_suggestions;
create policy library_book_suggestions_member_select
  on public.library_book_suggestions for select to authenticated
  using (
    (select private.has_role(array['admin'::text, 'librarian'::text]))
    or (
      (select private.is_club_member())
      and (status <> 'declined' or suggested_by = (select auth.uid()))
    )
  );
create policy library_book_suggestions_admin_update
  on public.library_book_suggestions for update to authenticated
  using ((select private.has_role(array['admin'::text, 'librarian'::text])))
  with check ((select private.has_role(array['admin'::text, 'librarian'::text])));
create policy library_book_suggestions_delete_owner_or_admin
  on public.library_book_suggestions for delete to authenticated
  using (
    (select private.has_role(array['admin'::text, 'librarian'::text]))
    or ((select private.is_club_member()) and suggested_by = (select auth.uid()) and status = 'suggested')
  );

-- Inquiries (admin + treasurer)
drop policy if exists "Admins can view inquiries" on public.inquiries;
drop policy if exists "Admins can update inquiries" on public.inquiries;
drop policy if exists "Admins can delete inquiries" on public.inquiries;
create policy "Admins can view inquiries"
  on public.inquiries for select to authenticated
  using ((select private.has_role(array['admin'::text, 'treasurer'::text])));
create policy "Admins can update inquiries"
  on public.inquiries for update to authenticated
  using ((select private.has_role(array['admin'::text, 'treasurer'::text])))
  with check ((select private.has_role(array['admin'::text, 'treasurer'::text])));
create policy "Admins can delete inquiries"
  on public.inquiries for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'treasurer'::text])));

-- Dues enforcement runs (admin + treasurer)
drop policy if exists dues_enforcement_runs_admin_select on public.dues_enforcement_runs;
create policy dues_enforcement_runs_admin_select
  on public.dues_enforcement_runs for select to authenticated
  using ((select private.has_role(array['admin'::text, 'treasurer'::text])));

-- Member profiles (admin + treasurer manage; self reads)
drop policy if exists member_profiles_select_self_or_admin on public.member_profiles;
drop policy if exists member_profiles_admin_insert on public.member_profiles;
drop policy if exists member_profiles_admin_update on public.member_profiles;
drop policy if exists member_profiles_admin_delete on public.member_profiles;
create policy member_profiles_select_self_or_admin
  on public.member_profiles for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.has_role(array['admin'::text, 'treasurer'::text]))
  );
create policy member_profiles_admin_insert
  on public.member_profiles for insert to authenticated
  with check ((select private.has_role(array['admin'::text, 'treasurer'::text])));
create policy member_profiles_admin_update
  on public.member_profiles for update to authenticated
  using ((select private.has_role(array['admin'::text, 'treasurer'::text])))
  with check ((select private.has_role(array['admin'::text, 'treasurer'::text])));
create policy member_profiles_admin_delete
  on public.member_profiles for delete to authenticated
  using ((select private.is_admin()));

-- User roles (self reads; admin + treasurer can read all)
drop policy if exists "Users can view their own role or admins view all" on public.user_roles;
create policy "Users can view their own role or admins view all"
  on public.user_roles for select to authenticated
  using (
    (select auth.uid()) = user_id
    or (select private.has_role(array['admin'::text, 'treasurer'::text]))
  );

-- Email alert settings (admin + treasurer + editor can SELECT; admin + treasurer can mutate)
drop policy if exists email_alert_settings_admin_all on public.email_alert_settings;
create policy email_alert_settings_officer_select
  on public.email_alert_settings for select to authenticated
  using ((select private.has_role(array['admin'::text, 'treasurer'::text, 'editor'::text])));
create policy email_alert_settings_admin_insert
  on public.email_alert_settings for insert to authenticated
  with check ((select private.has_role(array['admin'::text, 'treasurer'::text])));
create policy email_alert_settings_admin_update
  on public.email_alert_settings for update to authenticated
  using ((select private.has_role(array['admin'::text, 'treasurer'::text])))
  with check ((select private.has_role(array['admin'::text, 'treasurer'::text])));
create policy email_alert_settings_admin_delete
  on public.email_alert_settings for delete to authenticated
  using ((select private.is_admin()));

-- Email notifications log (admin + treasurer + editor can SELECT; admin can DELETE)
drop policy if exists email_notifications_log_admin_select on public.email_notifications_log;
drop policy if exists email_notifications_log_admin_delete on public.email_notifications_log;
create policy email_notifications_log_admin_select
  on public.email_notifications_log for select to authenticated
  using ((select private.has_role(array['admin'::text, 'treasurer'::text, 'editor'::text])));
create policy email_notifications_log_admin_delete
  on public.email_notifications_log for delete to authenticated
  using ((select private.is_admin()));

-- Storage policies for admin/editor
drop policy if exists "Admins can upload private club files" on storage.objects;
drop policy if exists "Admins can update private club files" on storage.objects;
drop policy if exists "Admins can delete private club files" on storage.objects;
drop policy if exists "Admins can upload public club assets" on storage.objects;
drop policy if exists "Admins can update public club assets" on storage.objects;
drop policy if exists "Admins can delete public club assets" on storage.objects;
drop policy if exists bulletin_photos_admin_or_owner_delete on storage.objects;

create policy "Admins can upload private club files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = any (array['newsletters'::text, 'member-docs'::text])
    and (select private.has_role(array['admin'::text, 'editor'::text]))
  );
create policy "Admins can update private club files"
  on storage.objects for update to authenticated
  using (
    bucket_id = any (array['newsletters'::text, 'member-docs'::text])
    and (select private.has_role(array['admin'::text, 'editor'::text]))
  )
  with check (
    bucket_id = any (array['newsletters'::text, 'member-docs'::text])
    and (select private.has_role(array['admin'::text, 'editor'::text]))
  );
create policy "Admins can delete private club files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = any (array['newsletters'::text, 'member-docs'::text])
    and (select private.has_role(array['admin'::text, 'editor'::text]))
  );

create policy "Admins can upload public club assets"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'public-assets'
    and (select private.has_role(array['admin'::text, 'editor'::text]))
  );
create policy "Admins can update public club assets"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'public-assets'
    and (select private.has_role(array['admin'::text, 'editor'::text]))
  )
  with check (
    bucket_id = 'public-assets'
    and (select private.has_role(array['admin'::text, 'editor'::text]))
  );
create policy "Admins can delete public club assets"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'public-assets'
    and (select private.has_role(array['admin'::text, 'editor'::text]))
  );

create policy bulletin_photos_admin_or_owner_delete
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'bulletin-photos'
    and (
      (select private.has_role(array['admin'::text, 'editor'::text]))
      or (
        (select private.is_club_member())
        and (storage.foldername(name))[1] = ((select auth.uid())::text)
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 5. Member Profile Additions (#3 Broadcast Opt-In & #6 Member #)
-- -----------------------------------------------------------------------------
alter table public.member_profiles
  add column if not exists email_broadcast_opt_in boolean not null default true;

alter table public.member_profiles
  add column if not exists member_number text;

alter table public.member_profiles
  drop constraint if exists member_profiles_member_number_len;

alter table public.member_profiles
  add constraint member_profiles_member_number_len
  check (member_number is null or char_length(trim(member_number)) <= 30);

-- -----------------------------------------------------------------------------
-- 6. Password Reset Codes Table (#1) — Service Role Only
-- -----------------------------------------------------------------------------
create table if not exists public.password_reset_codes (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_password_reset_codes_user_created
  on public.password_reset_codes (user_id, created_at desc);

alter table public.password_reset_codes enable row level security;

revoke all on table public.password_reset_codes from public, anon, authenticated;
grant all on table public.password_reset_codes to service_role;
grant usage, select on sequence public.password_reset_codes_id_seq to service_role;

-- -----------------------------------------------------------------------------
-- 7. Admin Activity Audit Log Table & RPC (#8)
-- -----------------------------------------------------------------------------
create table if not exists public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_username text not null,
  actor_role text not null,
  action_type text not null,
  target_type text not null,
  target_label text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_admin_audit_logs_created_at
  on public.admin_audit_logs (created_at desc);
create index if not exists idx_admin_audit_logs_actor
  on public.admin_audit_logs (actor_user_id);

alter table public.admin_audit_logs enable row level security;

drop policy if exists admin_audit_logs_admin_select on public.admin_audit_logs;
create policy admin_audit_logs_admin_select
  on public.admin_audit_logs for select to authenticated
  using ((select private.is_admin()));

revoke all on table public.admin_audit_logs from public, anon;
grant select on table public.admin_audit_logs to authenticated;
grant all on table public.admin_audit_logs to service_role;
grant usage, select on sequence public.admin_audit_logs_id_seq to service_role;

create or replace function public.log_admin_action(
  p_action_type text,
  p_target_type text,
  p_target_label text,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_username text;
  v_role text;
begin
  if v_uid is null or not private.is_officer() then
    raise exception 'Officer privileges required.' using errcode = '42501';
  end if;

  select ur.role into v_role
  from public.user_roles ur
  where ur.user_id = v_uid;

  select mp.username into v_username
  from public.member_profiles mp
  where mp.user_id = v_uid;

  insert into public.admin_audit_logs (
    actor_user_id,
    actor_username,
    actor_role,
    action_type,
    target_type,
    target_label,
    details
  )
  values (
    v_uid,
    coalesce(v_username, coalesce(v_role, 'officer')),
    coalesce(v_role, 'admin'),
    left(trim(coalesce(p_action_type, 'action')), 80),
    left(trim(coalesce(p_target_type, 'item')), 60),
    left(trim(coalesce(p_target_label, 'unknown')), 200),
    coalesce(p_details, '{}'::jsonb)
  );
end;
$$;

revoke all on function public.log_admin_action(text, text, text, jsonb) from public, anon;
grant execute on function public.log_admin_action(text, text, text, jsonb) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 8. Membership Applications & Renewals Table (#10)
-- -----------------------------------------------------------------------------
create table if not exists public.membership_applications (
  id bigint generated always as identity primary key,
  application_type text not null check (application_type = any (array['new'::text, 'renewal'::text])),
  membership_tier text not null check (membership_tier = any (array['Youth'::text, 'Regular'::text, 'Family'::text, 'Corporate'::text])),
  dues_amount_cad numeric(8,2) not null check (dues_amount_cad >= 0),
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  household_names text,
  email text not null check (char_length(trim(email)) between 5 and 200),
  phone text,
  city_province text,
  delivery_preference text not null default 'digital' check (delivery_preference = any (array['digital'::text, 'postal'::text])),
  payment_method text not null check (payment_method = any (array['etransfer'::text, 'in_person'::text, 'cheque_mail'::text])),
  payment_reference text,
  existing_username text,
  notes text,
  status text not null default 'submitted' check (status = any (array['submitted'::text, 'payment_received'::text, 'completed'::text, 'archived'::text])),
  admin_notes text,
  processed_by uuid references auth.users(id) on delete set null,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_membership_applications_status_created
  on public.membership_applications (status, created_at desc);
create index if not exists idx_membership_applications_processed_by
  on public.membership_applications (processed_by);

drop trigger if exists set_membership_applications_updated_at on public.membership_applications;
create trigger set_membership_applications_updated_at
  before update on public.membership_applications
  for each row execute function private.set_updated_at();

alter table public.membership_applications enable row level security;

drop policy if exists membership_applications_public_insert on public.membership_applications;
drop policy if exists membership_applications_officer_select on public.membership_applications;
drop policy if exists membership_applications_officer_update on public.membership_applications;
drop policy if exists membership_applications_officer_delete on public.membership_applications;

create policy membership_applications_public_insert
  on public.membership_applications for insert to anon, authenticated
  with check (
    status = 'submitted'
    and admin_notes is null
    and processed_by is null
    and processed_at is null
  );

create policy membership_applications_officer_select
  on public.membership_applications for select to authenticated
  using ((select private.has_role(array['admin'::text, 'treasurer'::text])));

create policy membership_applications_officer_update
  on public.membership_applications for update to authenticated
  using ((select private.has_role(array['admin'::text, 'treasurer'::text])))
  with check ((select private.has_role(array['admin'::text, 'treasurer'::text])));

create policy membership_applications_officer_delete
  on public.membership_applications for delete to authenticated
  using ((select private.has_role(array['admin'::text, 'treasurer'::text])));

revoke all on table public.membership_applications from public;
grant insert on table public.membership_applications to anon, authenticated;
grant select, update, delete on table public.membership_applications to authenticated;
grant all on table public.membership_applications to service_role;
grant usage, select on sequence public.membership_applications_id_seq to anon, authenticated, service_role;
