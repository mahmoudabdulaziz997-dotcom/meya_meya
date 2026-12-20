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
2. Run `sql/001_create_profiles.sql` once if the profiles schema is not present.
3. Run `sql/002_learning_platform.sql` once, in order.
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
