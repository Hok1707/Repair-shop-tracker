# Repair Desk pilot runbook

## Deployment

- Apply the versioned migrations to the intended Supabase project. Maintain separate projects and credentials for preview and production. Provision the first owner using the README instructions.
- In Supabase Auth, disable public registration, enable authenticator-app MFA, configure SMTP and the invite template, and allow the exact HTTPS application callback. Verify an invitation and first-time password setup with a synthetic staff account.
- Set Vercel's function region near the Supabase primary. Set `APP_ORIGIN` to the deployment's exact HTTPS origin and use a unique secret per environment. Keep Supabase elevated credentials, session secrets, and OpenAI keys in server-side environment settings.
- Record agreed retention and backup recovery targets before using real customer data. Restore a test backup to an isolated project and verify job, quote, and audit records. Use a privileged scheduled operation to call `public.prune_rate_windows()` daily.

## Release checks

- Run unit and database integration tests, lint, type checking, the production build, and the Chromium suite. Use two synthetic shop memberships to verify the access boundary before the pilot.
- Review screenshot evidence for the staff dashboard and valid and invalid customer tracking at 320 px and 1280 px. Verify quote confirmation and reduced motion.
- Verify fresh quote approvals and immediate revocation against the primary database. Check that customer responses are private and uncached, and sanitized logs omit identifiers, raw links, cookies, and prompts.
- Run the staging load exercise from the [scaling design](superpowers/specs/2026-11-30-repair-shop-tracker-design.md#scaling-design) with synthetic records. Record route latency, errors, database connection pressure, and lock waits.

## Pilot measurements

Record weekly customer status-call totals before and during the pilot. For on-time updates, count resolved on-time commitments and overdue active commitments from job deadlines and commitment history. Use on-time commitments divided by on-time plus missed commitments. Exclude future pending commitments and those replaced or cancelled before their deadline. Record AI retention settings before enabling drafting for staff.

## Platform administration

Provision a dedicated, confirmed Supabase Auth account for each platform administrator. Use an operator SQL session to insert the user's UUID into `app_private.platform_admins`. Grant no shop membership to that account. On first sign-in, the administrator enrolls MFA and is redirected to `/admin`. Remove the platform role by deleting that account's row from `app_private.platform_admins`. The database records both changes.

The dashboard exposes shop names, status, active member counts, and total repair counts. Suspension blocks new staff and customer operations. Reactivation restores access for unexpired links that have not been revoked. Keep the generated tracking link in the staff preview or clipboard until the staff member chooses a recipient in WhatsApp.

The additional one-minute limits are 30 sign-in attempts per trusted caller and 10 per account, 120 tracking reads per caller and 60 per verified repair, 10 link creations per staff account and 30 per shop, and 10 suspension actions per platform administrator. Review these starting thresholds with pilot traffic.
