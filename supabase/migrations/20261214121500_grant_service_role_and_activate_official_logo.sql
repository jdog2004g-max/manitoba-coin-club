-- Grant explicit table & sequence privileges to service_role for server-side Edge Functions
-- (member-auth, manage-members, update-member-password) and clear legacy test logo override
-- so the built-in official MCC silver bison medallion displays site-wide.

grant select, insert, update, delete on
  public.user_roles,
  public.member_profiles,
  public.bulletin_posts,
  public.meetings,
  public.events,
  public.announcements,
  public.newsletters,
  public.member_documents,
  public.resources,
  public.inquiries,
  public.site_settings
to service_role;

grant usage, select on all sequences in schema public to service_role;

update public.site_settings
set value = jsonb_set(value, '{club_logo_url}', '""'::jsonb, true)
where key = 'club_details'
  and value->>'club_logo_url' like '%untitled-design%';
