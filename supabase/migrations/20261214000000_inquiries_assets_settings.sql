-- Manitoba Coin Club Incorporated (MCC)
-- Inquiries Inbox, Public Assets Bucket (Show Posters / Membership PDF / Club Media),
-- Event Poster Columns, and Editable Site Content Settings

-- =============================================================================
-- 1. PUBLIC INQUIRIES TABLE (Contact & Membership Inquiries — Admin Inbox)
-- =============================================================================
create table if not exists public.inquiries (
  id bigint generated always as identity primary key,
  inquiry_type text not null default 'general'
    check (inquiry_type in ('general', 'membership', 'coin_show', 'appraisal', 'other')),
  sender_name text not null check (char_length(btrim(sender_name)) between 2 and 120),
  sender_email text not null check (sender_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  subject text not null check (char_length(btrim(subject)) between 2 and 160),
  message text not null check (char_length(btrim(message)) between 10 and 2000),
  status text not null default 'new'
    check (status in ('new', 'read', 'replied', 'archived')),
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists inquiries_status_created_idx
  on public.inquiries (status, created_at desc);

create trigger inquiries_set_updated_at
  before update on public.inquiries
  for each row execute function private.set_updated_at();

revoke all on public.inquiries from anon, authenticated;
grant insert on public.inquiries to anon;
grant select, insert, update, delete on public.inquiries to authenticated;

alter table public.inquiries enable row level security;

create policy "Visitors can submit inquiries"
  on public.inquiries
  for insert
  to anon, authenticated
  with check (status = 'new' and admin_notes is null);

create policy "Admins can view inquiries"
  on public.inquiries
  for select
  to authenticated
  using ((select private.is_admin()));

create policy "Admins can update inquiries"
  on public.inquiries
  for update
  to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy "Admins can delete inquiries"
  on public.inquiries
  for delete
  to authenticated
  using ((select private.is_admin()));

-- =============================================================================
-- 2. EVENT POSTER COLUMNS (Coin Show Poster PDF & Preview Image)
-- =============================================================================
alter table public.events
  add column if not exists poster_url text
    check (poster_url is null or poster_url ~* '^https?://'),
  add column if not exists poster_image_url text
    check (poster_image_url is null or poster_image_url ~* '^https?://');

-- =============================================================================
-- 3. PUBLIC STORAGE BUCKET (public-assets: Posters, Membership PDF, Official Logo/Photos)
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'public-assets',
  'public-assets',
  true,
  26214400,
  array[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/svg+xml'
  ]
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Admins can upload public club assets"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'public-assets'
    and (select private.is_admin())
  );

create policy "Admins can update public club assets"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'public-assets'
    and (select private.is_admin())
  )
  with check (
    bucket_id = 'public-assets'
    and (select private.is_admin())
  );

create policy "Admins can delete public club assets"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'public-assets'
    and (select private.is_admin())
  );

-- =============================================================================
-- 4. EDITABLE SITE CONTENT & BRANDING SETTINGS
-- =============================================================================
insert into public.site_settings (key, value)
values (
  'club_details',
  '{
    "mint_checkin_notes": "Located off Lagimodiere Boulevard (Route 20) near the Trans-Canada Highway in east Winnipeg. Visitor parking and room check-in notes: [TBD — Executive to confirm entrance/check-in instructions].",
    "history_milestones": "Additional historical milestones and archival highlights since 1954 can be updated here directly from the Executive Admin Portal ([TBD]).",
    "membership_pdf_url": "",
    "membership_pdf_label": "MCC New/Renewal Membership Application (PDF)",
    "club_logo_url": "",
    "venue_photo_url": "",
    "venue_photo_caption": "Winnipeg Royal Canadian Mint — monthly meeting venue",
    "show_photo_url": "",
    "show_photo_caption": "Manitoba Coin Club Annual Coin, Stamp & Collectible Show",
    "membership_tiers": [
      {
        "name": "Youth",
        "priceCad": 5,
        "eligibility": "Under age 18",
        "detail": "Requires parent or legal guardian name and signature on the application form.",
        "highlight": false
      },
      {
        "name": "Regular",
        "priceCad": 15,
        "eligibility": "Age 18 and older",
        "detail": "Full individual membership with voting privileges, newsletter, and portal access.",
        "highlight": true
      },
      {
        "name": "Family",
        "priceCad": 20,
        "eligibility": "Two or more at the same address",
        "detail": "Covers at least one Regular + one Youth member, or two or more Regular members residing at the same address.",
        "highlight": false
      },
      {
        "name": "Corporate",
        "priceCad": 25,
        "eligibility": "Organizations & institutions",
        "detail": "For numismatic organizations, museums, mints, and academic institutions (maximum 2 representatives permitted).",
        "highlight": false
      }
    ]
  }'::jsonb
)
on conflict (key) do nothing;
