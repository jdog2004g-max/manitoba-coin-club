# Manitoba Coin Club (MCC) Website — Setup & Deployment Guide

This site is built with **Astro (static output) + React Islands + Tailwind CSS v4**, deployed to **GitHub Pages** via GitHub Actions, and backed by **Supabase (Free Tier)** for authentication, dynamic club records, and private PDF newsletter storage.

---

## 1. What Is Already Provisioned on Supabase (`MCC Project`)

The database schema, Row-Level Security (RLS) policies, private storage buckets (`newsletters` and `member-docs`), initial 2027 second-Saturday meetings (excluding July/August), `[TBD]` Coin Show & Executive Board records, and the `update-member-password` Edge Function have already been applied to your Supabase project (`kouatzclksqvlmpxsyba`).

Migration and Edge Function source files are also versioned in this repo under:
- `supabase/migrations/20261213000000_initial_mcc_schema.sql`
- `supabase/functions/update-member-password/index.ts`

---

## 2. Create Your Member & Admin Accounts (One-Time Setup)

No passwords are ever stored in the website source code. Create two real accounts in Supabase Auth:

1. Open **Supabase Dashboard → Authentication → Sign In / Providers** and **disable "Allow new users to sign up"** (so only club-created accounts exist).
2. Go to **Authentication → Users → Add user → Create new user** (check **Auto Confirm User**):
   - **Shared Member Account:**
     - Email: `members@manitobacoinclub.org`
     - Password: *(choose an initial shared club password, min. 8 characters)*
   - **Executive Admin Account(s):**
     - Email: e.g. `admin@manitobacoinclub.org` *(or the President/Webmaster's email)*
     - Password: *(choose a strong unique admin password)*
3. Copy each new user's **UUID** from the Users table and run the following in **Supabase Dashboard → SQL Editor** to assign their roles:

```sql
insert into public.user_roles (user_id, role, display_name)
values
  ('<MEMBER_USER_UUID>', 'member', 'MCC Shared Member Account'),
  ('<ADMIN_USER_UUID>',  'admin',  'MCC Executive Admin')
on conflict (user_id) do update
set role = excluded.role, display_name = excluded.display_name;
```

Once assigned:
- Members sign in at `/members/` using only the **shared member password** (mapped to `PUBLIC_MEMBER_EMAIL`).
- Executive admins sign in at `/admin/` using their **Admin email + password**, and can upload PDFs, edit meetings/show/board info, and rotate the shared member password anytime.

---

## 3. GitHub Pages Deployment (Subpath Preview & Custom Domain)

1. Push this repository to GitHub (default branch: `main`).
2. In your GitHub repo, go to **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
3. Go to **Settings → Secrets and variables → Actions → Variables** (or **Secrets**) and add:

| Name | Value | Required? |
| --- | --- | --- |
| `PUBLIC_SUPABASE_URL` | `https://kouatzclksqvlmpxsyba.supabase.co` | **Yes** |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_9D-ITK09ovggHdchav461w_MqoO9XZw` | **Yes** |
| `PUBLIC_MEMBER_EMAIL` | `members@manitobacoinclub.org` | Optional (defaults to `members@manitobacoinclub.org`) |
| `PUBLIC_SITE_URL` | *(leave blank for GitHub subpath preview; set to `https://manitobacoinclub.org` when moving to custom domain)* | Optional |
| `PUBLIC_BASE_PATH` | *(leave blank for automatic `/<repo-name>` subpath preview; set to `/` when moving to custom domain)* | Optional |

4. Push to `main` (or trigger **Actions → Deploy Manitoba Coin Club to GitHub Pages → Run workflow**). Your executive preview will deploy automatically to `https://<username>.github.io/<repo-name>/` with all routes, assets, and navigation links subpath-aware.

> **Note on Security:** `PUBLIC_SUPABASE_PUBLISHABLE_KEY` is intentionally safe for browser bundles—all access to private newsletter PDFs, member notices, and admin writes is enforced server-side by PostgreSQL & Storage Row-Level Security. Never place a `service_role` or `sb_secret_...` key in GitHub Actions frontend variables.

---

## 4. Local Development

```bash
cp .env.example .env
# Fill in PUBLIC_SUPABASE_URL and PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm install
npm run dev      # http://localhost:4321
npm run build    # Runs astro check + static build to dist/
```

To test a GitHub Pages subpath locally:

```bash
PUBLIC_BASE_PATH=/manitoba-coin-club npm run build
PUBLIC_BASE_PATH=/manitoba-coin-club npm run preview
```
