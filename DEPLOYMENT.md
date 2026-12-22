# Meya Meya production deployment

## Current architecture

Meya Meya remains a Flask application serving the existing SPA, with Supabase Auth/PostgreSQL and Google Drive as the initial media provider. The production entrypoint is `backend/wsgi.py`.

## Recommended low-cost deployment

Use one Render Web Service for the Flask app. The checked-in `render.yaml` uses Gunicorn and serves the existing frontend and API from one HTTPS origin. This avoids CORS complexity and does not require a second frontend build.

Required Render environment variables:

```text
SUPABASE_URL
SUPABASE_PUBLISHABLE_KEY
FRONTEND_ORIGINS=https://your-domain.com
APP_BASE_URL=https://your-domain.com
FLASK_ENV=production
FLASK_DEBUG=0
GOOGLE_DRIVE_CLIENT_ID
GOOGLE_DRIVE_CLIENT_SECRET
GOOGLE_DRIVE_REFRESH_TOKEN
TEACHER_SIGNUP_CODE
```

Never commit `.env`, service-role keys, Google refresh tokens, or passwords. The Supabase publishable key may be used by the browser, but it must not be confused with a service-role key.

## Database release procedure

1. Back up the production Supabase project.
2. Use the Supabase GitHub integration with working directory "." and production branch master. Check migration history before release. The timestamped files under supabase/migrations are authoritative. Do not also run sql/ manually. If earlier versions were installed manually, reconcile migration history first.
3. Confirm the classroom migration completed, homework is a private bucket, and there are no other permissive storage policies. Audit existing teacher/admin profiles and parent links: old roles are preserved. Keep confirm-email enabled, disable anonymous sign-in, configure custom SMTP for non-team email, and allow the exact HTTPS callback URLs /?confirmed=1 and /?recover=1 under Auth URL Configuration. Set Site URL to the same origin as APP_BASE_URL.
4. Confirm RLS is enabled and test student, teacher, parent, and admin access with separate accounts.
5. Never point production at a temporary or local database.

## Health checks

- `/api/health` reports API and database status.
- `/api/ready` returns HTTP 200 only when the database can be queried.
- Render should use `/api/health` as its liveness check; use `/api/ready` for release validation.

## Google Drive

The server creates resumable upload sessions and stores only Drive file IDs and metadata in PostgreSQL. Students receive the Drive preview iframe URL, but the Drive file must be shared with their Google account. Google Drive preview is suitable for initial low-cost use, not guaranteed production streaming or high concurrency.

## Backups and operations

Enable Supabase backups and test a restore before real student data is loaded. Keep application logs in the hosting provider, monitor 5xx responses and `/api/health`, rotate Google OAuth refresh tokens, and use a custom domain with the provider-managed HTTPS certificate.

## Initial setup

Deploy the Render blueprint from repository root, Python runtime, master, free plan. Set APP_BASE_URL and FRONTEND_ORIGINS to the actual HTTPS origin (no path). Rotate TEACHER_SIGNUP_CODE before accepting signups. Never configure a secret key in SUPABASE_PUBLISHABLE_KEY. Use an sb_publishable_ key. Do not publish this repository as a static site.

Teachers register with the new code. The code alone does not authorize access: after verifying identity and the confirmed Auth UUID, an owner approves the specific request in Supabase SQL Editor:

```sql
update public.profiles p set role='teacher'
from auth.users u where p.id=u.id and u.email_confirmed_at is not null
and p.requested_role='teacher' and p.role='student'
and p.id='REPLACE_WITH_VERIFIED_UUID'::uuid returning p.id;
```

Students supply their guardian's exact email. Parents register separately and confirm that address. Opening their dashboard links matching verified students. Verify addresses carefully; owners must review/remove stale parent_children links if guardians change. Enroll verified students by email from their course. Assignments apply to the whole course. Select the student before correcting, grading or reviewing. Weekly windows run from Monday 00:00 UTC, grouped by due date and exam start. Averages use the latest corrected attempt and latest exam grade, equally weighted, excluding ungraded work.

## Private Drive setup

Enable Drive API in Google Cloud. Configure OAuth consent for the owner and a Web application OAuth client. For one-time authorization with Google OAuth Playground, add https://developers.google.com/oauthplayground as an authorized redirect URI, enable your own OAuth credentials in Playground settings, request offline access with https://www.googleapis.com/auth/drive.file and consent using the Drive owner account. Exchange the code and store the refresh token (not the access token), client ID and client secret only in the server environment. Avoid a long-lived deployment with consent in Testing mode; refresh tokens may expire. No API key or service account is needed.

Uploads go to the owner's My Drive root. Keep General access Restricted. By default grant individual students Viewer access. Optionally set GOOGLE_DRIVE_AUTO_VIEWER=1 to allow a verified enrolled student to click Enable access on an app-uploaded file. This grants their verified email persistent Google Reader access without sending mail. The email must belong to a Google account. No public links are created. Revoke permissions manually on withdrawal, replacement or transfer. The app cannot revoke a Google permission. Test with two enrolled accounts and an unshared account, including mobile browsers with third-party cookies restricted. Wait for Google to process videos before testing. Chunk retries work while the page stays open. A failed registration may leave an unlinked Drive file. Check the owner's storage periodically. Never make files public to fix playback.

## Verification

Run Python unittest discovery from backend with the project's requirements. For policy tests install @electric-sql/pglite under tmp, set NODE_PATH to the absolute tmp/node_modules directory, then run node tests/classroom.cjs. This simulates Supabase Auth and Storage; also verify with real users before launch. Back up private Storage objects and Drive files separately from PostgreSQL. Keep encrypted offsite exports and test restores.

## Senior 2 and updates

After applying the course setup migration, teachers with no courses can choose Set up Programming & ICT · Senior 2. This is an explicit action, not demo seeding. Students must verify their own accounts before enrollment. The student picker selects whose work is being reviewed, not who receives an assignment. The weekly form loads the saved review for the selected Monday-based UTC week. The installable web app requires an internet connection; private files are not cached by the worker.
