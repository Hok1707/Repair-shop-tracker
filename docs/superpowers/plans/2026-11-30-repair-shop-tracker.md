# Repair Shop Tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pilot a staff repair dashboard and a private customer page that supports quote approval, status updates, and pickup.

**Architecture:** One Next.js app serves the staff dashboard and customer routes. Supabase Auth and Postgres enforce staff access, while narrow database operations handle customer access and commit quote decisions and audit events together.

**Tech Stack:** Next.js App Router, TypeScript, Tailwind CSS, Motion for React, Zustand, Supabase Auth and Postgres, Vercel, Playwright, and the OpenAI Responses API for optional drafting.

**Spec:** [Repair shop tracker design](../specs/2026-11-30-repair-shop-tracker-design.md)

## Development workflow tools

- **Ponytail** (`engineering-suite-ponytail:ponytail`). Use the smallest change that meets the task. Reuse existing components, server actions, and database functions before adding infrastructure or dependencies.
- **Caveman** (`$caveman`). Keep progress updates and handoffs concise while preserving exact commands, errors, and verification results.
- **Context7**. Look up version-relevant library documentation when using unfamiliar or version-sensitive APIs. For Next.js, start with the installed documentation under `node_modules/next/dist/docs/` as required by `AGENTS.md`.
- **UI/UX Pro Max** (`$ui-ux-pro-max`). Use for staff dashboard, intake, sign-in, and customer tracking changes. Check responsive layout, keyboard access, contrast, and reduced motion against the project's design.
- **ECC** (`ecc@ecc`). Select the ECC skill that fits the task, such as `ecc:source-command-build-fix` for build failures or `ecc:source-command-test-coverage` for coverage gaps. Use its Chrome DevTools integration when interactive browser debugging is useful.

## Global Constraints

- Pilot one phone repair shop with manual link sharing and synthetic data in development and previews.
- Require active shop membership and authenticator-app MFA for staff access. Scope shop data using deny-by-default database policies.
- Generate customer link tokens from at least 32 cryptographically random bytes and store only their digest. Default to 30 days from issue.
- Treat possession of an active link as authorization for that job's customer view and quote response. Record the actor as a link holder.
- Bind approval to the exact quote version. Store monetary amounts as integers in minor units with an explicit currency code.
- Keep elevated credentials server-side. Use private no-store caching for customer responses and keep tokens, contact details, and raw AI prompts out of operational logs.
- Apply the spec's visual direction as each screen is built. Use the shared color and type tokens, visible keyboard focus, text status labels, and reduced-motion support.
- Use a staff-scoped Zustand provider for temporary shared UI state, local React state for form controls, and URL search parameters for filters. Keep business records and credentials on the existing server paths.
- Keep the app stateless and the authorization-sensitive reads on the primary. Use shop-scoped queries and cursor pagination with a 50-row default for staff lists and history.
- Payments, automated messages, device photos, QR intake receipts, and digital service receipts are outside the pilot.

## Review Focus

- Removing a staff member with an open browser session cuts off their next protected request. Task 1.
- Turning an old approval form back into a live browser tab cannot approve a revised quote. Task 3.
- Opening links for two repairs in one browser keeps each customer session scoped to its job. Task 2.
- Revoking a link stops a previously exchanged session from submitting a decision. Task 3.
- An unavailable model leaves the current repair and manual messaging workflow usable. Task 4.

---

## Task 1 — Staff access, intake, and job list

**Files**

- Create `package.json`, `package-lock.json`, `src/app/layout.tsx`, `src/app/globals.css`, and framework configuration for the Next.js app.
- Create `supabase/config.toml`, `supabase/migrations/202611300001_staff_and_jobs.sql`, and `supabase/seed.sql` for local data and authorization.
- Create `src/lib/supabase/server.ts`, `src/lib/staff/access.ts`, and `src/lib/repairs/jobs.ts` for request-scoped authentication and job access.
- Create `src/components/staff/staff-ui-provider.tsx` for the scoped Zustand store and `src/components/staff/mobile-navigation.tsx` for the drawer.
- Create routes under `src/app/sign-in/`, `src/app/mfa/`, `src/app/staff/jobs/`, and `src/app/staff/team/` for sign-in, MFA, intake, and membership management.
- Create `playwright.config.ts` and `tests/staff-access.spec.ts`.

**Interfaces**

- `requireStaff(shopId: string): Promise<{ userId: string; shopId: string; role: "owner" | "staff" }>`
- `createJob(shopId: string, input: { customerName: string; contact: string; deviceMake: string; deviceModel: string; reportedIssue: string }): Promise<{ jobId: string }>`
- `listJobs(shopId: string, input: { cursor?: string; status?: RepairStatus }): Promise<{ items: JobSummary[]; nextCursor: string | null }>` for the dashboard. Each summary includes the job ID, device make and model, and status.

- [ ] Scaffold the app and local Supabase. Define `npm run lint` using ESLint, `npm run typecheck` using `tsc --noEmit`, and `npm run test:e2e` using Playwright. Add a test fixture that enrolls synthetic staff in MFA and can make requests using their real local sessions.
- [ ] Write `owner can invite staff and staff can create a Received job`, `shop data is isolated through the app and database API`, and `removed or single-factor staff lose data access`. Assert the created job appears in the correct shop list, cross-shop reads return no records, prohibited writes fail, and a browser session opened before member removal cannot read the next protected request. Assert only an owner can change membership and that the change is audited.
- [ ] Run `npm run test:e2e -- tests/staff-access.spec.ts`. Expect failures because the staff routes and policies are missing.
- [ ] Implement the first migration, staff access checks, invitation and MFA flows, and intake. Seed two synthetic shops and a local owner bootstrap fixture. Scope reads and writes by current membership and MFA, enforce shop relationships with foreign keys, and record membership changes transactionally. On job-specific staff routes, resolve the shop from the job through a session-bound query and check membership before the operation. Provision the production owner through a documented one-time operator step.
- [ ] Test list pagination with more than 50 seeded jobs, including tied timestamps and a second shop. Verify the next page has no duplicate or cross-shop rows. Back the list with a shop-scoped index and a stable cursor ordered by creation time and ID.
- [ ] Write a browser test that opens the mobile drawer from the header, closes it with Escape, restores focus on dismissal, and resets it after navigation. Assert the repair status filter survives reload and Back navigation. Run the staff tests and confirm the new case fails before the dashboard controls exist.
- [ ] Define the design tokens in `src/app/globals.css`. Build the Repairs dashboard with a desktop table, stacked summaries on phones, a URL-backed status filter, and an accessible New repair action. Install and lock `motion` and `zustand`. Use URL navigation to close the drawer and a staff-scoped in-memory store with `navigationOpen: boolean` and `setNavigationOpen(open: boolean): void`. Animate the drawer with Motion and keep focus behavior independent of its transition.
- [ ] Rerun the focused tests, then `npm run lint` and `npm run typecheck`. Expect all commands to pass.
- [ ] Commit the completed slice with `feat: add staff access and repair intake`.

## Task 2 — Private customer tracking and staff-issued links

**Files**

- Create `supabase/migrations/202611300002_customer_links.sql` for job-scoped links, update commitments, audit events, and narrow customer reads.
- Create `src/lib/repairs/customer-links.ts` for token handling and the public response projection.
- Create `src/lib/repairs/update-commitments.ts` for deadlines, publishing updates, and dashboard follow-up queries.
- Create `src/components/customer/repair-progress.tsx` for the status timeline and its current-step animation.
- Create `src/app/track/[jobId]/page.tsx`, `src/app/track/[jobId]/exchange/route.ts`, and `src/app/track/[jobId]/details/route.ts`.
- Add share, replace, revoke, deadline, and publish-update actions under `src/app/staff/jobs/[jobId]/`. Add follow-up filters to the staff job list. Create `tests/customer-links.spec.ts` and `tests/update-commitments.spec.ts`.

**Interfaces**

- Consume `requireStaff(shopId)` from Task 1.
- `issueLink(shopId: string, jobId: string): Promise<{ url: string; expiresAt: string }>`, `revokeLink(shopId: string, jobId: string): Promise<void>`, and `loadCustomerJob(jobId: string, token: string): Promise<CustomerJob | null>`.
- `CustomerJob` starts with `status`, `updates: string[]`, and `nextUpdateBy: string | null`, with the deadline formatted for the shop's time zone. Task 3 adds `quote`. The tracking route uses an opaque job identifier and a separate secret token.
- `setNextUpdate(shopId: string, jobId: string, dueAt: string | null): Promise<void>` sets, replaces, or removes the commitment. `publishUpdate(shopId: string, jobId: string, input: { message: string; nextDueAt?: string }): Promise<void>` fulfills the active commitment and can open another. Inputs are ISO 8601 instants with an explicit offset.
- `listUpdateFollowUps(shopId: string, input: { filter: "due_today" | "overdue"; cursor?: string }): Promise<{ items: Array<JobSummary & { nextUpdateBy: string }>; nextCursor: string | null }>` returns active jobs ordered by deadline and job ID, using the shop's time zone for the day boundary.

- [ ] Write `two repair links keep separate sessions`, `expired and revoked links return the same denial`, and `public tracking exposes only the allowed fields`. Assert link replacement invalidates the old URL, old cookies cannot load data after revocation, anonymous database reads get no job data, and tracking responses send private no-store and no-referrer headers.
- [ ] Write `commitments appear on tracking and in the right staff queue` and `publishing and rescheduling preserve commitment outcomes`. Use fixed times around shop-local midnight and an exact deadline. Check that an unauthorized staff session cannot edit the commitment, tracking never returns commitment history, publishing at the deadline counts as on time, and rescheduling after it leaves a missed commitment in history.
- [ ] Run `npm run test:e2e -- tests/customer-links.spec.ts tests/update-commitments.spec.ts`. Expect failures because tracking, link exchange, and commitments are missing.
- [ ] Implement audited issuance and revocation, the same-origin fragment exchange, and the public view. On successful exchange set the job-scoped Secure, HttpOnly, SameSite cookie, remove the fragment, and load the public projection. Verify the digest, expiry, and revocation on each read. Enforce shared rate limits for exchanges across server instances. Keep only the cookie value or request body as the credential in transit over HTTPS and omit both from logs.
- [ ] Build the customer view around the status headline and vertical progress timeline. Animate the current-step highlight without delaying status visibility. Apply the spec's stacked mobile layout and two-column desktop layout, and use the same generic unavailable-link message for invalid, expired, and revoked links.
- [ ] Add Next update by beneath the status and the Due today and Overdue staff filters. Save and resolve commitments in the same database transaction as the history entry or published update. Store the shop's IANA time-zone identifier and use it for deadline input, display, and filtering.
- [ ] Rerun `npm run test:e2e -- tests/customer-links.spec.ts tests/update-commitments.spec.ts`. Expect all cases to pass.
- [ ] Commit the completed slice with `feat: add private repair tracking links`.

## Task 3 — Quotes, concurrent decisions, and pickup

**Files**

- Create `supabase/migrations/202611300003_quotes_and_transitions.sql` for immutable quote contents and transactional state changes.
- Create `src/lib/repairs/quotes.ts` and `src/app/track/[jobId]/quote/route.ts`.
- Extend the staff and tracking pages and `src/lib/repairs/customer-links.ts`. Create `tests/quote-workflow.spec.ts`.

**Interfaces**

- `issueQuote(shopId: string, jobId: string, input: { scope: string; amountMinor: number; currency: string }): Promise<{ version: number }>`
- `decideQuote(jobId: string, token: string, input: { version: number; decision: "approved" | "declined" }): Promise<"recorded" | "already_recorded" | "conflict" | "invalid_link">`
- `CustomerJob.quote` is either `null` or `{ version, scope, amountMinor, currency, decision }`. Public quote writes use a same-origin JSON POST with a session-bound CSRF token.

- [ ] Write `an issued quote supports intake to pickup`. Assert approval of the current version permits moving into In repair and Ready for pickup. Add cases for declined and cancelled repairs ending as Returned unrepaired, and revised quotes blocking further work pending a new decision. Assert both closing states clear the active update deadline and record its outcome.
- [ ] Write `stale forms, invalid CSRF, and revoked cookies cannot decide a quote` and `concurrent decisions append exactly one audit event`. Assert an old version or conflicting repeat returns conflict, invalid, expired, or revoked credentials return a generic denial, and two identical submissions leave exactly one decision and event. Assert a GET or link preview cannot record any decision.
- [ ] Run `npm run test:e2e -- tests/quote-workflow.spec.ts`. Expect failures because quote operations and transition controls are missing.
- [ ] Implement quote and status operations with one database transaction per mutation. Serialize issuance, revocation, quote decisions, commitment changes, and guarded status transitions on the same job row. Clear active commitments during closure. Validate the link and version inside the decision transaction. Prevent direct writes that bypass the audit path. Record the quote decision actor as a link holder and rate-limit public writes.
- [ ] Show the scope and total alongside the approve and decline actions. Put the pending quote before the timeline on phones. Show and announce confirmation only after the server accepts a decision. Give staff a clearly labeled distinction between private notes and customer-facing updates.
- [ ] Run `npm run test:e2e -- tests/quote-workflow.spec.ts tests/customer-links.spec.ts tests/staff-access.spec.ts`. Expect all workflows to pass.
- [ ] Commit the completed slice with `feat: add versioned quotes and pickup workflow`.

## Task 4 — Staff-reviewed AI drafting

**Files**

- Create `src/lib/repairs/draft-update.ts` and `src/app/staff/jobs/[jobId]/draft-update/route.ts`.
- Extend the staff job page. Create `tests/draft-update.spec.ts`.

**Interfaces**

- `draftCustomerUpdate(input: { status: RepairStatus; language: string }): Promise<{ text: string }>`. `RepairStatus` is the job status defined in Tasks 1 and 3.
- The route loads the job in the caller's authorized shop context and passes only the current status and chosen language to the drafting function.

- [ ] Write `draft request sends only allowed fields` and `staff can edit a draft and continue when AI is unavailable`. With a test model adapter, assert outbound content contains only the two approved fields and drafting instructions. Assert a nonmember cannot invoke it, a model failure leaves manual messaging available, and a successful draft changes no published update until staff explicitly acts.
- [ ] Run `npm run test:e2e -- tests/draft-update.spec.ts`. Expect failures because the draft action is missing.
- [ ] Implement the server-side Responses API call with `store: false`, no tools, and a server-only API key. Render output as editable plain text. Skip live API calls in automated tests and verify provider retention settings before enabling the feature.
- [ ] Rerun `npm run test:e2e -- tests/draft-update.spec.ts`. Expect all cases to pass.
- [ ] Commit the completed slice with `feat: add staff-reviewed repair updates`.

## Task 5 — Data retention and pilot release

**Files**

- Create `supabase/migrations/202611300004_contact_retention.sql` and an owner-only retention action under `src/app/staff/jobs/[jobId]/`.
- Create `tests/pilot-release.spec.ts`, `docs/pilot-runbook.md`, and `README.md`.

**Interfaces**

- `deleteCustomerContact(shopId: string, jobId: string): Promise<void>` removes the name and contact method when the shop's configured retention period has elapsed after job closure.

- [ ] Write `only an owner can remove contact details after retention`. Assert early deletion and cross-shop deletion are denied, an eligible closed job loses its name and contact method, and quote and status history remains readable to authorized staff.
- [ ] Run `npm run test:e2e -- tests/pilot-release.spec.ts`. Expect failure because retention is absent.
- [ ] Implement owner-only deletion and document onboarding, retention-period selection, invitation setup, redacted logs, and local and hosted environments.
- [ ] Run `npm run lint`, `npm run typecheck`, `npm run test:e2e`, `npm run build`, and `npm audit --omit=dev`. Expect all functional checks to pass. Review and remediate audit findings that affect the production app before the pilot.
- [ ] On a Vercel preview with isolated synthetic data, verify HTTPS, customer response headers, redacted logs, and the intake-to-pickup flow. Restore a test backup into an isolated database and verify repaired job and quote history before enrolling real customers. In the runbook, record the weekly status-call baseline and how to calculate the on-time update rate from commitment history.
- [ ] Check the staff list and customer quote at 320 px and 1280 px. Verify keyboard operation and visible focus, normal-text contrast of at least 4.5:1, and reduced-motion behavior. Inspect the pending, approved, ready-for-pickup, and unavailable-link views.
- [ ] Capture and review Playwright screenshots of the dashboard and customer quote at both widths with synthetic records.
- [ ] In Playwright, emulate reduced motion and verify that the drawer, timeline highlight, and quote confirmation render without transitions. Verify the approval button remains usable and the confirmation is announced after the successful response.
- [ ] Record the Vercel and Supabase regions, database recovery targets, and the pilot load baseline in the runbook. Run the spec's staging exercise with 20 shops, 20,000 synthetic jobs, and 25 concurrent users. Capture route-level p95 latency, unexpected errors, and database connection and lock metrics. Compare against the initial targets and fix observed bottlenecks before increasing pilot traffic.
- [ ] Commit the completed slice with `feat: prepare repair tracker pilot`.
