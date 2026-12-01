# Repair Desk Theme, Khmer, and Platform Admin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Add persistent theme and language preferences, an aggregate-only super-admin dashboard, stronger abuse controls, and staff-controlled sharing.

**Architecture:** Render preferences with the existing Next.js App Router. Keep platform authorization and suspension in Supabase Postgres, and reuse the shared rate-limit meter. Share updates through WhatsApp after copying the draft after staff review.

**Tech Stack:** Next.js, TypeScript, CSS tokens, Supabase Auth and Postgres, Vitest, and Playwright.

**Spec:** [Approved design](../specs/2026-12-01-theme-khmer-platform-admin-design.md)

## Global constraints

- Preserve existing routes, shop workflows, and private tracking links. Use the project's documented UI and development workflows.
- Super admins use dedicated accounts with MFA. The role grants shop metadata and aggregate counts only.
- Preserve staff- and customer-authored text. Localize interface copy and formatting using the selected language and shop time zone.
- Keep preferences separate from authorization. Preserve private no-store behavior for staff, platform, and tracking responses.
- Staff preview and send messages themselves. Keep raw tracking links out of analytics, provider URL query strings, and server logs.

## Review focus

- Preference cookies render the right theme and document language before hydration, including on a direct tracking link. Task 1.
- Khmer changes displayed dates and amounts while preserving user-authored content. Task 2.
- A platform admin with a legacy staff membership still cannot access shop repair data. Task 3.
- Unknown or invalid tracking links cannot consume a valid repair's rate allowance. Task 4.
- Opening WhatsApp leaves the tracking link out of the destination URL and sends nothing from Repair Desk. Task 5.

## Task 1 — Theme and preference controls

**Files:** Create `src/lib/preferences.ts`, `src/app/preferences/actions.ts`, `src/components/preference-controls.tsx`, and `tests/preferences.test.ts`. Extend `src/app/layout.tsx`, `src/app/globals.css`, and `tests/browser.spec.ts`.

**Interfaces:** `Theme = "system" | "light" | "dark"`, `Locale = "en" | "km"`, `getPreferences(): Promise<{ theme: Theme; locale: Locale }>`, and `savePreferences(form: FormData): Promise<void>`. Defaults are System and English.

- [ ] Test missing or invalid cookie values, explicit themes, System theme changes, and persistence after reload. Assert the selected locale appears on the HTML root on first render.
- [ ] Run `npm test -- tests/preferences.test.ts` and `npm run test:e2e -- tests/browser.spec.ts`. Confirm the new preference checks fail before the implementation.
- [ ] Add validated cookies and shared theme tokens. Use CSS media queries for System mode. Expose labeled keyboard-operable controls and keep existing focus, contrast, and reduced-motion behavior.
- [ ] Rerun the focused checks. Check light and dark contrast and capture desktop and mobile screenshots. Commit the passing slice.

## Task 2 — English and Khmer interface

**Files:** Create `src/lib/messages/en.ts`, `src/lib/messages/km.ts`, `src/lib/messages/index.ts`, and `tests/messages.test.ts`. Extend `src/lib/repair.ts` and the existing landing, auth, staff, and tracking pages and components.

**Interfaces:** `messagesFor(locale: Locale)` returns a typed catalog. Extend `money` and `formatDeadline` with a default-English locale argument so existing callers keep working. Map known server validation and status result codes to catalog keys.

- [ ] Test matching catalog keys, Khmer headings and controls on the main flows, untranslated authored messages, and shop-zone date display for both locales.
- [ ] Run `npm test -- tests/messages.test.ts` and the relevant Chromium tests. Confirm the Khmer assertions fail before localization.
- [ ] Localize landing, authentication and invitation, staff navigation, intake, dashboard, job details, team management, and customer tracking. Add a Khmer font fallback and test wrapping at 320 px and 1280 px. Preserve quote, note, and update contents.
- [ ] Rerun unit and browser checks with the Khmer and English flows. Commit the passing slice.

## Task 3 — Aggregate-only platform admin and suspension

**Files:** Create `supabase/migrations/202612010001_platform_admin.sql`, `src/lib/platform-admin.ts`, `src/app/admin/page.tsx`, `src/app/admin/actions.ts`, and `tests/platform-admin.spec.ts`. Extend `tests/database.test.ts`, `src/proxy.ts`, `next.config.ts`, and `docs/pilot-runbook.md`.

**Interfaces:** Dedicated `platform_admins` and `platform_audit` data. Define `is_platform_admin()`, `platform_shop_page(...)`, and `set_shop_suspension(p_shop uuid, p_suspended boolean)`. The directory returns shop ID, name, suspension state, active membership count, and aggregate repair count. Keep private staff and customer fields outside its result type.

- [ ] Write failing database tests for access without MFA, normal-staff denial, dual-role isolation, directory projection, and audit entries. Prove suspension blocks staff RPCs and customer link validation, details, and quote decisions. Test that reactivation restores unexpired, unrevoked links.
- [ ] Run `npm test -- tests/database.test.ts` and the new dashboard test. Confirm the platform behavior is absent.
- [ ] Implement dedicated MFA-gated functions and deny platform-only accounts shop data access even with legacy memberships. Apply shop state checks to server guards, database policies, and all customer RPCs. Record real state changes atomically. Use the approved confirmation step and the shared rate-limit meter for suspension writes before shipping the route.
- [ ] Rerun tests with a synthetic platform user and two local shops. Confirm the dashboard is accessible in both languages. Commit the passing slice.

## Task 4 — Sign-in, tracking, and link issuance limits

**Files:** Create `src/lib/rate-limit.ts` and `tests/rate-limit.test.ts`. Update `src/app/auth/actions.ts`, `src/lib/customer-api.ts`, `src/app/staff/[shopId]/actions.ts`, and `docs/pilot-runbook.md`.

**Interfaces:** `checkRateLimit(bucket: string, limit: number): Promise<"allowed" | "limited" | "unavailable">` wraps the existing Postgres meter. Use a trusted proxy identity and keyed hashes for anonymous caller and normalized sign-in account buckets. The meter uses fixed one-minute windows.

- [ ] Write boundary tests for separate buckets, expired windows, unavailable meter behavior, and resource limits applied only after authorization. Confirm sign-in stays generic and route throttles return HTTP 429 with `Retry-After`.
- [ ] Run `npm test -- tests/rate-limit.test.ts tests/database.test.ts`. Confirm the new outcomes fail before wiring.
- [ ] Route existing exchange and quote limits through the helper. Add initial limits of 30 sign-in attempts per caller and 10 per account, 120 tracking reads per caller and 60 per verified repair, 10 link creations per staff account and 30 per shop, and 10 suspension writes per administrator per minute. Keep the current exchange and approval limits and document tuning from pilot traffic.
- [ ] Keep generic failures for unauthorized tracking. Fail closed for security-sensitive writes when the meter is unavailable. Verify no sensitive values enter rate-limit records, diagnostics, or browser errors.
- [ ] Rerun the tests and the live local workflow. Commit the passing slice.

## Task 5 — Staff-controlled message sharing

**Files:** Create `src/components/share-repair-message.tsx`, `src/lib/share-message.ts`, and `tests/share-message.test.ts`. Integrate with the existing freshly generated link UI in `src/components/action-form.tsx` and the staff repair detail route. Extend `tests/hosted-flow.spec.ts`.

**Interfaces:** `buildRepairShareMessage(locale: Locale, link: string): string` creates a short preview and tracking link. Use the in-memory link already returned by issuance. Offer a preview, copy action, and a plain WhatsApp link.

- [ ] Test English and Khmer messages and confirm the preview contains neither customer contact nor private notes. Test copy fallback, WhatsApp navigation, and clearing the previous preview when a link is replaced or revoked.
- [ ] Run `npm test -- tests/share-message.test.ts` and the focused Playwright test. Confirm the share surface is absent.
- [ ] Implement explicit user-triggered sharing and localized feedback. Open WhatsApp with a fixed URL that contains no tracking link or draft content. Keep clipboard failure recoverable with selectable preview text.
- [ ] Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e` against local Supabase. Verify sharing with synthetic data and commit the passing slice.
