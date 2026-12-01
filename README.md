# Repair Desk

Repair Desk is a repair shop tracker for staff intake, versioned quotes, private customer tracking links, and pickup. Staff can promise a next update and see which updates are due or overdue. Customers use the link to view approved updates and respond to the current quote.

## Run locally

Use Node.js 22 or later, npm, and Docker Desktop for local Supabase.

```sh
npm ci
npx supabase start
cp .env.example .env.local
npm run dev
```

Copy the local API URL, publishable key, and secret (or legacy service-role) key from the Supabase CLI output into `.env.local`. Set `CUSTOMER_SESSION_SECRET` to a random value of at least 32 characters. Use `openssl rand -hex 32` to generate a value and keep it out of source control. Set `APP_ORIGIN` to the exact browser origin. Restart Next.js after populating the environment.

### Bootstrap the first owner

Create a confirmed email/password user in Supabase Auth. For local development, use a synthetic email and an app-specific password. Then use the SQL editor or a local Postgres client as an operator to associate that user with a shop.

```sql
with owner_account as (
  select id from auth.users where email = 'hengkimhok07@gmail.com' and email_confirmed_at is not null
), new_shop as (
  insert into public.shops (name, time_zone, retention_days)
  select 'Pilot Phone Repair', 'Asia/Phnom_Penh', 180 from owner_account
  returning id
)
insert into public.shop_memberships (shop_id, user_id, role)
select new_shop.id, owner_account.id, 'owner' from new_shop cross join owner_account;
```

Sign in and enroll an authenticator on first use. Owners can invite staff under **Team**. Local invitations appear in the Supabase local mail inbox. Use the invite template under `supabase/templates/` for hosted installations and configure the exact application callback, staff invites, and TOTP in Supabase Auth before admitting users.

### Optional AI drafts

Set `OPENAI_API_KEY` and `OPENAI_MODEL` to enable English and Khmer drafts. The app sends the repair status and selected language. Staff can review and edit the draft before publishing an update. The rest of the app works without these settings.

## Verification

```sh
npm test
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

Vitest runs pure-function tests and the production SQL migrations in embedded Postgres with a small fixture for Supabase session claims. The default Playwright tests capture the entry page and customer states, using synthetic responses for the customer quote UI. To run the full browser flow, point the app at local Supabase and export `PILOT_TEST_EMAIL`, `PILOT_TEST_PASSWORD`, and `PILOT_TEST_TOTP_SECRET` for a synthetic owner with MFA and exactly one shop. The test creates a synthetic repair and quote. Set `PLAYWRIGHT_BASE_URL` if the local app is already running.

See the [pilot runbook](docs/pilot-runbook.md) for deployment and release checks.
