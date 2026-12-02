# Deployment Guide

Arkan Platform is deployed as one full-stack service on Render. The Express API serves the built React/Vite frontend and applies checked-in PostgreSQL migrations at startup.

## Render service

The repository's `render.yaml` is the source of truth for the service:

- Runtime: Node.js
- Build: Corepack enables pnpm 11.24.0, installs from `pnpm-lock.yaml`, then builds the frontend and API.
- Start: `pnpm start`
- Health check: `/api/healthz`
- Custom domain: `arkan.fs.kg`
- Database: external PostgreSQL (the current deployment uses Supabase PostgreSQL).

Use the Render Blueprint or keep the dashboard settings aligned with `render.yaml`. Do not deploy the frontend to Firebase separately; the API serves `artifacts/website-builder/dist` on the same origin.

## Required environment settings

Configure these in Render's environment settings. Never commit actual values:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `SESSION_SECRET` | At least 32 random characters; the session cookie is Secure, HttpOnly, and SameSite=Lax |
| `OTP_HASH_SECRET` | Recommended independent random secret for OTP HMACs; if absent, OTPs use `SESSION_SECRET` |
| `PUBLIC_APP_URL`, `FRONTEND_URL`, `ALLOWED_ORIGINS` | Exact public origins; do not use `*` |
| `EMAIL_USER`, `EMAIL_PASS`, `SMTP_HOST`, `SMTP_PORT` | Signup, password reset, and admin MFA email delivery |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Server-side Supabase Storage access; never expose the service role key to Vite |
| `SUPABASE_STORAGE_BUCKET` | Existing certificate/image bucket; preserve its current visibility as required by public certificate links |
| `SUPABASE_RECEIPTS_BUCKET` | Dedicated private bucket for payment files; default name is `payment-receipts-private` |

Set `NODE_ENV=production` and configure the Node version required by `render.yaml`. Production startup rejects a missing or short `SESSION_SECRET`.

### Supabase Storage setup

Create `payment-receipts-private` in Supabase Storage and ensure it is a **private** bucket before enabling receipt uploads. The server verifies privacy and changes a public bucket to private before uploading. Receipt uploads are checked by file signature, limited to 10 MB, renamed to random names, and returned with a signed URL valid for 60 seconds. Certificate assets continue to use the existing certificate bucket and public URLs.

The mail provider must be configured and deliverable for administrators to complete the mandatory email-based second factor.

## Database migrations and backups

The API applies the checked-in Drizzle migrations on startup. Never run `drizzle-kit push --force` as a production deployment step. Back up the production database before deploying schema changes and verify migration output in Render logs.

Configure daily automated PostgreSQL backups with an offsite copy through the database provider, and periodically test a restore into a separate database. These provider-level schedules and restore drills cannot be configured from this repository.

## Domain, HTTPS, and security headers

Render terminates TLS for `arkan.fs.kg`; verify the custom domain and certificate in the Render dashboard. The application adds HSTS, CSP, clickjacking protections, and the requested browser security headers. If additional subdomains are later introduced, verify that each supports HTTPS before retaining `includeSubDomains`.

The CORS allowlist must contain only exact trusted origins. The service uses cookie credentials and must never combine them with a wildcard origin.

## Email DNS and operations

Configure SPF and DKIM records from the selected email provider and publish DMARC with `p=none` first; monitor reports, then progress to `quarantine` and `reject` after confirming legitimate senders. These DNS records must be added at the domain's DNS provider.

Configure Render/database-provider alerts for service outages and database health. Add an alert/notification for successful admin sign-ins in the operational monitoring provider if required.

The `security.txt` file is served from `/.well-known/security.txt`. Ensure `security@arkan.fs.kg` is a monitored contact address before publishing.

## Local development

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm start
```

Use local environment files for database, email, and Supabase settings. `.env` files are ignored by Git; do not place secrets in frontend variables because Vite embeds them in the browser bundle.

## Manual security actions

- Rotate any credential that has ever been exposed, including database, SMTP, session, and Supabase service-role credentials; update Render and redeploy. Removing a file does not erase Git history.
- Enable and verify provider-side daily offsite backups and a restore test.
- Publish and gradually enforce SPF, DKIM, and DMARC.
- Confirm the private Supabase bucket and monitored `security.txt` contact.
- Configure WAF, admin-login alerts, and downtime alerts at the hosting/provider layer.
