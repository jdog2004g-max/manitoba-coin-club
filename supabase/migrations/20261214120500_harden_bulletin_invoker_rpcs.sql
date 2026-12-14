-- Switch member-callable bulletin RPCs from SECURITY DEFINER to SECURITY INVOKER
-- with strict BEFORE UPDATE trigger enforcement so members can only close their own posts.

create or replace function public.get_my_bulletin_quota()
returns jsonb
language plpgsql
stable
security invoker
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

create or replace function private.enforce_bulletin_post_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_admin() then
    return new;
  end if;

  -- Non-admins may ONLY close/withdraw their own pending or approved post
  if old.author_id <> auth.uid() then
    raise exception 'You may only close your own bulletin board posts.'
      using errcode = '42501';
  end if;

  if old.status not in ('pending', 'approved') or new.status <> 'expired' then
    raise exception 'Members may only close their own active or pending bulletin posts.'
      using errcode = '42501';
  end if;

  -- Preserve all immutable fields on non-admin updates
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

revoke all on function private.enforce_bulletin_post_update() from public;

drop trigger if exists bulletin_posts_enforce_update on public.bulletin_posts;
create trigger bulletin_posts_enforce_update
  before update on public.bulletin_posts
  for each row execute function private.enforce_bulletin_post_update();

drop policy if exists "bulletin_posts_admin_update" on public.bulletin_posts;
drop policy if exists "bulletin_posts_update_admin_or_owner_close" on public.bulletin_posts;
create policy "bulletin_posts_update_admin_or_owner_close"
  on public.bulletin_posts
  for update
  to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.is_club_member())
      and author_id = (select auth.uid())
      and status in ('pending', 'approved')
    )
  )
  with check (
    (select private.is_admin())
    or (
      (select private.is_club_member())
      and author_id = (select auth.uid())
      and status = 'expired'
    )
  );

create or replace function public.close_my_bulletin_post(target_post_id bigint)
returns boolean
language plpgsql
security invoker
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
