-- Fix anon SELECT policies on show_dealers and gallery_photos
-- Splitting anon and authenticated policies prevents Postgres from evaluating
-- private.is_admin() (to which anon intentionally has no EXECUTE grant) during
-- anonymous public reads of published dealers and gallery photos.

drop policy if exists "show_dealers_public_select" on public.show_dealers;

drop policy if exists "Public can view published coin show dealers" on public.show_dealers;
create policy "Public can view published coin show dealers"
  on public.show_dealers
  for select
  to anon
  using (is_published = true);

drop policy if exists "Authenticated can view published dealers and admins view all" on public.show_dealers;
create policy "Authenticated can view published dealers and admins view all"
  on public.show_dealers
  for select
  to authenticated
  using (is_published = true or (select private.is_admin()));

drop policy if exists "gallery_photos_public_select" on public.gallery_photos;

drop policy if exists "Public can view published gallery photos" on public.gallery_photos;
create policy "Public can view published gallery photos"
  on public.gallery_photos
  for select
  to anon
  using (is_published = true);

drop policy if exists "Authenticated can view published gallery photos and admins view all" on public.gallery_photos;
create policy "Authenticated can view published gallery photos and admins view all"
  on public.gallery_photos
  for select
  to authenticated
  using (is_published = true or (select private.is_admin()));
