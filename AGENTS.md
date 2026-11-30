# Repair shop tracker

## Product goal

Help a repair shop log jobs, send quotes for customer approval, and show customers repair progress through a shareable link. Start with one phone repair shop as a pilot unless the project owner chooses another audience.

## Development

- Use Next.js App Router, TypeScript, Tailwind CSS, Supabase Postgres and Auth, and Vercel. See [the repair shop tracker design](docs/superpowers/specs/2026-11-30-repair-shop-tracker-design.md) for system and security requirements.
- Build in end-to-end slices. Start with staff sign-in, repair intake, and the job list. Then add customer links, quote decisions, and status history.
- Use the design's shared palette and typography. Keep customer status and quote actions easy to find on phones, and verify keyboard access and text contrast on the screens you change.
- Use Motion for short animations and honor reduced motion. Use Zustand only for shared, temporary staff UI state. Keep repair records, quote decisions, permissions, and tokens in their server-managed paths.
- Keep schema changes in versioned SQL migrations. Use synthetic customer and device data for development and tests.
- Run the repository's lint, type-check, and relevant test commands when available. Exercise the changed staff or customer workflow before reporting it complete.

## Product rules

- Use invite-only staff accounts with MFA. Check current shop membership and role on the server and enforce shop access with database row-level security.
- Serve customer pages through revocable, expiring links backed by hashed tokens. Return only the fields allowed by the design and prevent caching and credential logging.
- Bind each quote decision to the exact quote version. Store prices in minor units with a currency code. Record quote decisions and status changes in the job history.
- Show only the active Next update by deadline on the customer page. Use the shop's time zone for staff follow-up views and preserve prior commitment outcomes in job history.
- Keep privileged credentials server-side and give preview deployments their own data and credentials. Use synthetic data in development, previews, and AI evaluations.
- Keep instances stateless. Scope queries by shop, paginate staff lists, and use primary reads for membership, link revocation, and quote decisions.
- Keep AI drafting staff-only and use an explicit list of allowed input fields. Treat model output as plain text, and require staff review before sharing it.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
