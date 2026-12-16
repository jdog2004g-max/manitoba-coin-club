-- Manitoba Coin Club — Member Library Book Suggestions
-- Allows approved members to recommend new books/catalogues for the club library
-- and enables Executive officers / Club Librarian to review, approve, or add them directly to the catalog.

create table if not exists public.library_book_suggestions (
  id bigint generated always as identity primary key,
  suggested_by uuid not null references auth.users(id) on delete cascade,
  suggester_username text not null,
  suggester_display_name text not null,
  title text not null check (char_length(trim(title)) between 2 and 200),
  author text check (author is null or char_length(trim(author)) <= 140),
  category text not null default 'Numismatic History' check (
    category in (
      'Numismatic History',
      'Coin & Paper Money Catalogues',
      'Token & Medal Catalogues',
      'Auction Catalogues',
      'Compact Discs',
      'CNA Journals'
    )
  ),
  edition_year text check (edition_year is null or char_length(trim(edition_year)) <= 60),
  isbn text check (isbn is null or char_length(trim(isbn)) <= 60),
  reference_url text check (reference_url is null or char_length(trim(reference_url)) <= 500),
  estimated_price text check (estimated_price is null or char_length(trim(estimated_price)) <= 60),
  reason text not null check (char_length(trim(reason)) between 5 and 1000),
  status text not null default 'suggested' check (
    status in ('suggested', 'under_review', 'approved', 'acquired', 'declined')
  ),
  admin_notes text check (admin_notes is null or char_length(trim(admin_notes)) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists library_book_suggestions_user_idx
  on public.library_book_suggestions (suggested_by, created_at desc);

create index if not exists library_book_suggestions_status_idx
  on public.library_book_suggestions (status, created_at desc);

drop trigger if exists library_book_suggestions_set_updated_at on public.library_book_suggestions;
create trigger library_book_suggestions_set_updated_at
  before update on public.library_book_suggestions
  for each row execute function private.set_updated_at();

create or replace function private.enforce_library_suggestion_insert()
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
  v_recent_count integer := 0;
begin
  if v_uid is null or not private.is_club_member() then
    raise exception 'Only approved Manitoba Coin Club members can suggest library books.'
      using errcode = '42501';
  end if;

  if not v_is_admin then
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

  new.suggester_username := coalesce(v_username, case when v_is_admin then 'admin' else 'member' end);
  new.suggester_display_name := coalesce(v_display_name, case when v_is_admin then 'Executive Admin' else 'MCC Member' end);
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

revoke all on function private.enforce_library_suggestion_insert() from public;

drop trigger if exists library_book_suggestions_enforce_insert on public.library_book_suggestions;
create trigger library_book_suggestions_enforce_insert
  before insert on public.library_book_suggestions
  for each row execute function private.enforce_library_suggestion_insert();

revoke all on public.library_book_suggestions from anon, authenticated;
grant select, insert, update, delete on public.library_book_suggestions to authenticated;
grant select, insert, update, delete on public.library_book_suggestions to service_role;

alter table public.library_book_suggestions enable row level security;

drop policy if exists "library_book_suggestions_member_select" on public.library_book_suggestions;
create policy "library_book_suggestions_member_select"
  on public.library_book_suggestions
  for select
  to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.is_club_member())
      and (status <> 'declined' or suggested_by = (select auth.uid()))
    )
  );

drop policy if exists "library_book_suggestions_member_insert" on public.library_book_suggestions;
create policy "library_book_suggestions_member_insert"
  on public.library_book_suggestions
  for insert
  to authenticated
  with check (
    (select private.is_club_member())
    and suggested_by = (select auth.uid())
    and status = 'suggested'
  );

drop policy if exists "library_book_suggestions_admin_update" on public.library_book_suggestions;
create policy "library_book_suggestions_admin_update"
  on public.library_book_suggestions
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

drop policy if exists "library_book_suggestions_delete_owner_or_admin" on public.library_book_suggestions;
create policy "library_book_suggestions_delete_owner_or_admin"
  on public.library_book_suggestions
  for delete
  to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.is_club_member())
      and suggested_by = (select auth.uid())
      and status = 'suggested'
    )
  );

grant usage, select on all sequences in schema public to service_role;
