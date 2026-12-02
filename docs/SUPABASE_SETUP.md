# Supabase Setup

## Environment variables

Set these values in `.env` for this project or in a local `.env.local` file. `.env` is ignored by Git. Next.js loads both files, with `.env.local` taking precedence over `.env`:

- `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: preferred publishable key for browser and server clients.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: legacy compatibility key. It is used only when the publishable key is unset.
- `NEXT_PUBLIC_SITE_URL`: public application URL used for recovery redirects.

Do not set `SUPABASE_SERVICE_ROLE_KEY` in browser code or expose it through `NEXT_PUBLIC_*`. Keep it unused unless a future server-only privileged workflow explicitly requires it.

## Apply the profile migration

Before live review use, manually run `202612020001_profiles.sql`, `202612020002_review_workspace.sql`, and `202612020003_profiles_backfill.sql` in the Supabase SQL editor in filename order. The backfill migration is separate and idempotent; it inserts only missing profiles and preserves existing profile data. No remote migration is applied automatically.

## Auth configuration

In Supabase Auth URL configuration:

- Set the Site URL to `http://localhost:3000` for local development.
- Add `http://localhost:3000/auth/callback` to Redirect URLs for email confirmation and password recovery.
- Add a wildcard or exact production `/auth/callback` URL before production deployment.
- Configure email confirmation and password recovery templates to use the Supabase callback link or project redirect flow.
- The app exchanges the callback `code` for a session and permits only `/dashboard` or `/update-password` as internal destinations.

## Email and recovery callback compatibility

The app supports Supabase callback `code` exchange and `token_hash&type` verification. Confirmation and recovery links must resolve to `/auth/callback` and may include `next=/dashboard` or `next=/update-password`. The callback rejects internal destinations outside those two paths.

## PDF processing setup

PDF uploads use browser-to-private-Storage transfer and a 20 MB limit. The server processing action downloads only the owner-authenticated private object and marks the material `processing`, then `ready` only when usable text is stored, or `failed` for invalid, encrypted, corrupted, or scanned-only PDFs.

## Verification status

Registration, login, logout, recovery, RLS reads/updates, and cross-user isolation require a real test Supabase project. They are not claimed verified while credentials are absent.
