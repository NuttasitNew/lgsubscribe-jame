This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
pnpm dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Databases: development vs production

Everything on a local machine (`pnpm dev`, `pnpm start`, Prisma CLI, scripts, integration tests) uses the development Neon branch from `.env.development.local`, which must contain `DATABASE_ENV=development`. `lib/db/database-target.ts` refuses any local connection without that marker, so the production credentials that `vercel env pull` writes into `.env.local` are never used by accident. Only Vercel deployments (`VERCEL_ENV=production|preview`) skip the check.

- Prisma CLI loads `.env.development.local` by default (`prisma.config.ts`); it never loads `.env.local`.
- Production values for deliberate operator commands live in `.env.vercel-production.local` (not auto-loaded by Next.js). Pull them with `vercel env pull .env.vercel-production.local --environment=production`, never into `.env.production.local`.
- A deliberate production command needs the flag on that command only, e.g. `ALLOW_PRODUCTION_DATABASE=yes pnpm prisma migrate deploy`.
- The development branch's migration history differs from production: apply single migrations there with `pnpm prisma db execute --file prisma/migrations/<name>/migration.sql`, not `migrate deploy`.

## LINE webhook and backoffice

The LINE webhook stores raw events, LINE profiles, messages, chat summaries, and daily activity in Neon Postgres. The backoffice uses password authentication and database-backed per-user permissions; LINE overview, users and messages are protected by the `line.view` permission.

1. Pull the Vercel Development environment after connecting the Neon Marketplace resource:

   ```bash
   npx vercel@latest env pull .env.local --environment=development --yes
   ```

2. Add `SETTINGS_ENCRYPTION_KEY` (`openssl rand -base64 32`) and `BACKOFFICE_DESIGN_PREVIEW=true` to `.env.local`. Never commit their values. Enter the LINE Channel secret and Channel access token at `/backoffice/line/settings/` (permission `line.manage`); `LINE_CHANNEL_SECRET`/`LINE_CHANNEL_ACCESS_TOKEN` env vars are only a fallback while nothing is saved.

3. Apply database migrations and start the app:

   ```bash
   pnpm db:migrate
   pnpm dev
   ```

4. Open [http://localhost:3000/backoffice/](http://localhost:3000/backoffice/). After deployment, configure LINE Developers to send events to:

   ```text
   https://your-domain.example/api/line/webhook/
   ```

The trailing slash is intentional because this project uses trailing-slash routes.

LINE credentials saved in the backoffice are AES-256-GCM encrypted with `SETTINGS_ENCRYPTION_KEY` (the key name is authenticated data, so rows cannot be swapped), stored in `IntegrationSecret` with only the last four characters in clear for identification, and every set/clear is written to `IntegrationSecretAudit`. The browser never receives saved values back. A new access token is verified against LINE's bot info API before it replaces the old one. `lib/settings/integration-secrets.ts` loads all secrets in one query and keeps the decrypted values in server memory for 5 minutes (concurrent misses share one query; the last values are kept through a database outage), so webhooks do not query Neon per request. Saving clears the cache on that instance; other instances use the new value within 5 minutes.

### Website traffic and backoffice login

- Set `BACKOFFICE_USERNAME` (defaults to `admin`), `BACKOFFICE_PASSWORD_HASH` (`scrypt:<32 hex salt>:<128 hex hash>`; scrypt uses the hex salt string and a 64-byte output), and a random `BACKOFFICE_SESSION_SECRET` of at least 32 characters. Passwords are never stored in plain text. Sessions expire after 24 hours and password/secret changes invalidate them. Login attempts are limited in Postgres across serverless instances.
- Set `WEB_ANALYTICS_ENABLED=true` and a separate random `WEB_ANALYTICS_SECRET` of at least 32 characters on the intended deployment. Keep the analytics secret stable. Development and production must use separate databases. Deploy the committed migration with `prisma migrate deploy` before enabling traffic collection; do not use `db push` against production.
- `/backoffice/analytics/` provides six recent month shortcuts, any-month selection, inclusive Bangkok start/end dates (maximum 366 days), distinct visitors across the whole period, a daily graph/table including zero-traffic days after collection begins, and top pages. `/backoffice/` redirects there. Invalid dates and database failures are displayed explicitly.
- After analytics consent, public navigation and contact clicks record idempotent events using the server's time. A one-year HttpOnly anonymous visitor cookie and a renewable 30-minute session cookie identify the browser/session; only HMAC hashes are stored. Events include path, source/medium, sanitized UTM campaign, referrer hostname, device, optional Vercel country code, and contact method. Raw IPs, full referrers, arbitrary query strings, and backoffice visits are excluded. Google click IDs are hashed only with advertising consent. Source signals persist within the browser session across internal navigation. Changing devices/clearing cookies can count another visitor.
- `components/tracking-consent.tsx` offers necessary-only, analytics, or analytics plus advertising choices and allows changes. Do Not Track/Global Privacy Control override tracking choices. Withdrawal removes first-party cookies and updates Google's consent state. The existing GA4 tag `G-1P70VTZQZH` loads only on the production domain after analytics consent, with explicit SPA pageviews and contact events. Advertising consent gates Google click IDs/ad storage; personalization remains disabled. Vercel's existing independent, cookieless analytics remains unchanged.
- Schema migration and environment changes must precede production deployment. Local `.env.production.local` edits do not update Vercel automatically.

### Google Ads + GA4 daily snapshots

- The browser-confirmed LG account is `758-859-7274` and the GA4 property is `553934775`, with the stream `15767751903` and tag `G-1P70VTZQZH`. GA4 is already linked to Ads. The existing GA4 `contact_click` import is Secondary and active; the separate Primary `Outbound click` had no recorded data at the October 5 inspection. This implementation preserves those account settings and keeps contact clicks distinct from sales.
- Configure `GOOGLE_ADS_CUSTOMER_ID`, `GA4_PROPERTY_ID`, and a dedicated random `GOOGLE_REPORT_SYNC_SECRET` (32+ characters). The authenticated `/api/backoffice/google-script/` download builds the script for this account and the configured site. It contains a sensitive inbound sync secret and is returned with `private, no-store`.
- Use the Google Ads download in Google Ads > Tools > Bulk actions > Scripts (no Advanced API dependency). Use the GA4 download (`?source=ga4`) in a separate Google Apps Script project with the AnalyticsData service. The observed Google Ads Advanced APIs dialog exposed legacy Analytics v3, so it is not used for GA4. Authorize each script and schedule daily after the production endpoint is deployed. Both exporters read reports and send complete daily snapshots; they contain no campaign/budget mutations. Google authorization must be reviewed because the platform's requested permissions can be broader than this script's operations.
- Each run refreshes the previous 35 completed Bangkok days so late conversions are updated. `BACKFILL_FROM` and `BACKFILL_UNTIL` can import an older period, up to 366 days in one run. The backoffice history section generates scripts for the selected start/end range; incomplete current days are excluded. Each provider can only return historical data it actually collected. Ads captures daily campaign impressions/clicks/cost/Primary and All conversions; GA4 captures daily active users/sessions/views and contact clicks by session source/medium. Reports are fetched before uploading, paginated, and tagged for thresholding/sampling/other-row loss. API errors never produce fake zero snapshots.
- `/api/analytics/google-sync/` validates account IDs, dates, currency/timezone, finite metrics and an HMAC over the raw request body plus a five-minute timestamp. One atomic daily upsert replaces prior data; older snapshots cannot overwrite newer ones. Google metrics remain separate from first-party events. Daily active users are never summed to claim unique users for the full date range.
- Server-side pull (no Google-side trigger needed): Vercel Cron calls `/api/cron/google-sync` daily at 20:00 UTC (03:00 Bangkok) with `Authorization: Bearer $CRON_SECRET`. It refreshes the last 7 completed Bangkok days from the Google Ads REST API and GA4 Data API (OAuth refresh token + Ads developer token; see `.env.example`) and writes through the same validated `saveGoogleSnapshot` upsert. Providers fail independently (HTTP 502 if any failed). Backfill with `curl -H "Authorization: Bearer $CRON_SECRET" "https://<host>/api/cron/google-sync?from=2026-10-04&to=2026-10-12"` (to ≤ yesterday, ≤ 366 days). Without the Google env vars it answers 503 listing the missing names.
- Until the production endpoint, account authorization and scheduling are complete, backoffice displays “รอเชื่อมต่อเพื่อรับรายงานจริง”; local tests are not proof of a live Google sync.
- Prepared private drafts in the LG account: Ads script `12445193` (“LG Subscribe - Daily Google Ads Reports”) and Apps Script project `1T6-dmrnj0_gYxgPkeegNV16Oms5t-2aQseteu1uIZaXZNyCBsj6UizoW` (“LG Subscribe - Daily GA4 Reports”). Their receiver secret remains a placeholder until production setup. For GA4, `?source=ga4_manifest` downloads `appsscript.json` with the AnalyticsData v1beta dependency and only `analytics.readonly` plus external HTTP transport scopes. Account grant and live executions remain pending.

Run the additional development database checks with `RUN_WEB_ANALYTICS_INTEGRATION=true pnpm test -- test/web-analytics-database.integration.test.ts test/google-sync-database.integration.test.ts`.

Run the real-database integration test only against a disposable or development database:

```bash
RUN_DATABASE_INTEGRATION=true pnpm test -- test/line-webhook-database.integration.test.ts
```

## SEO back office MCP server and CLI

`/api/mcp/` is an MCP server for SEO articles (OAuth sign-in with a back office account that has `seo.manage`), and `tools/lg-seo` is a terminal client for it. Apply the migration with `ALLOW_PRODUCTION_DATABASE=yes pnpm prisma migrate deploy` before deploying. Details: [feature/backoffice/mcp/README.md](feature/backoffice/mcp/README.md).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

### Backoffice users and permissions

- Run `prisma migrate deploy` against the intended database, then run `node scripts/seed-backoffice-owner.mjs` with that environment loaded before deploying this version. The seed creates the owner from `BACKOFFICE_USERNAME` and `BACKOFFICE_PASSWORD_HASH` only when absent; it never resets an existing owner. Existing admin password and 24-hour sessions remain usable after the migration. The environment hash is now bootstrap material; subsequent user password changes are stored as scrypt hashes in `BackofficeUser`.
- `/backoffice/users/` creates users and edits display name, password, permission checkboxes and active status. Five permissions cover website statistics, Google reports, Google connection scripts, LINE data and user management. Menus include six backoffice routes only. Every page/API enforces its corresponding permission; Google sync secret downloads require `google.manage`.
- New login sessions bind the user ID, password hash and `sessionVersion`. Status/permissions are read from the database on each request. Saving a user increments the version so previous sessions stop working, including on password reset or disabling. Existing owner sessions are accepted only while the database owner remains active and has the original password hash.
- The owner always has all permissions and cannot be disabled; only the owner can edit its own record. Other user managers cannot remove their own user-management permission or disable themselves. User changes are recorded in `BackofficeUserAudit` without passwords or password hashes. No public sign-up or user deletion is exposed.

### Import existing Vercel traffic

Run `prisma migrate deploy` with the intended database configuration, then `node scripts/import-vercel-traffic.mjs production` (or `development`). The optional start/end arguments are ISO dates; defaults cover 9 August 2026 through today in UTC. Daily visitors/pageviews and exact period-level unique counts are stored independently of website events and Google reports. Import is atomic and rejects partial/error responses; older imports cannot overwrite newer records. Credentials come from the matching ignored `.env.vercel-production.local`/`.env.development.local`, and `production` also needs `ALLOW_PRODUCTION_DATABASE=yes`; CLI authentication stays on the operator machine. Vercel limits each query to 62 days, so pass a start/end range of at most 62 days. Daily sync: Vercel Cron calls `/api/cron/vercel-traffic` at 00:30 UTC (07:30 Bangkok) with `Authorization: Bearer $CRON_SECRET`; it refreshes from the 1st of the month containing (yesterday − 29 days) through yesterday UTC using `VERCEL_ANALYTICS_TOKEN`, with the same upserts and periods. Backfill with `?from=YYYY-MM-DD&to=YYYY-MM-DD` (≤ 62 days, to ≤ yesterday UTC). Without the token it answers 503. Vercel date buckets remain UTC; daily unique visitors are not additive across days.
