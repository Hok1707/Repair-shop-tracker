# Repair shop tracker design

## Pilot

Start with one phone repair shop. Staff log repairs, issue and revise quotes, and share a private customer link through the shop's usual messaging app. Customers use the link to review a quote and check progress. The first release covers intake through pickup. Track the weekly count of customer status calls before and during the pilot and the share of promised updates made on time.

After the pilot, evaluate a QR code on printed intake receipts that opens the existing private tracking link. Evaluate a digital service receipt after pickup with the work performed, amount paid, and any shop-provided warranty terms. Payments, automatic messages, and device photos are also outside the pilot.

## Architecture

Use Next.js App Router, TypeScript, and Tailwind CSS for the staff dashboard, customer pages, and server endpoints. Use Supabase Postgres and Auth for data and staff sign-in, and Vercel for deployment. A single full-stack app keeps authentication and deployment in one codebase. A separately deployed API would support independent clients and deployments, with an extra service to operate. The pilot uses the single-app approach.

Store shops, staff memberships, jobs, quote versions, customer links, and job history in Postgres. Scope shop-owned records by shop and enforce their relationships with database constraints. Staff create a job, send a quote, then move it through Received, In repair, Ready for pickup, and Collected. The app shows quote decisions separately from repair status. Store monetary amounts as integers in minor units with an explicit currency code.

For the pilot, intake uses a customer name, one contact method, device make and model, and the reported issue. An issued quote has a scope description and one total. Staff can publish a customer-facing update explicitly. Moving into In repair or Ready for pickup requires an approved current quote. A revision requires a new decision, and staff pause work pending approval. Staff can close a job as Returned unrepaired when the customer cancels or declines the quote.

### Next update commitment

- On an open job, staff can set an optional **Next update by** date and time. Show it below the customer status as the time by which the shop plans to post an update. Store the instant in Postgres and use the shop's configured time zone for display and the **Due today** staff filter.
- The staff dashboard offers **Due today** and **Overdue** views. Overdue means an active deadline is earlier than the current time. Due today shows remaining deadlines on the shop's current calendar day, including a deadline equal to the current time. Sort each view by earliest deadline.
- Publishing a customer-facing update fulfills the active commitment and records the publish time. Staff may set another deadline in the same action. Replacing or removing a deadline records the previous commitment in job history. Closing a job clears any active deadline and records why. Apply each change and its history entry in one transaction.
- Count an update as on time if published at or before the promised time. Exclude commitments replaced or cancelled before their deadline from the rate. Count overdue active commitments and deadlines missed before replacement or cancellation as missed. Report still-pending future commitments separately.

### State management

- Use **Zustand** for shared, temporary staff UI state. Start with the mobile navigation drawer, which the header, drawer, and navigation links all need to control. Instantiate the store inside a staff-scoped client provider with a deterministic closed default. Keep it in memory and reset it on navigation. [Zustand's Next.js guide](https://zustand.docs.pmnd.rs/learn/guides/nextjs)
- Use local React state for forms and individual components. Keep the repair status filter in the URL so refresh, back, and forward restore the view.
- Keep jobs, quote decisions, permissions, and customer sessions in the existing server and database paths. Exclude customer data, quote data, and tokens from the store. Server Components never read or modify the store. [Next.js Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components)

## Scaling design

### Pilot topology

Staff and customer browsers use one Next.js deployment. Vercel serves static assets from its CDN and runs the stateless app in the region closest to the selected Supabase primary. The app uses request-scoped Supabase Auth and database access. Keep application instances interchangeable and use a shared rate-limit store for public link operations. Use the Supabase Data API for routine queries and database functions. If a server function needs direct SQL, use a connection pool suited to short-lived serverless clients. [Vercel function regions](https://vercel.com/docs/functions/configuring-functions/region) · [Supabase connection options](https://supabase.com/docs/guides/database/connecting-to-postgres)

Keep customer tracking and authenticated staff responses private and uncached. Serve customer-link validation, membership checks, quote decisions, and immediate post-write reads from the primary so staff revocation and quote revisions take effect on the next request. Keep transactions short. Serialize conflicting writes on the affected job, so writes for unrelated repairs can proceed independently.

### More shops and larger job histories

- Treat each shop as a tenant from the first migration. Use shop-scoped foreign keys and row-level security. Resolve access from live membership, and validate a selected shop on every server request. Use the active shop as the scope for list queries, follow-ups, and rate limits where a shop is established.
- Use cursor pagination beginning at 50 rows for staff job lists and history. Include a stable ID as a tie-breaker when sorting by creation time, deadline, or event time. Query only one page and fetch detailed history on demand.
- Index the actual query patterns. Start with jobs by shop and creation time, the active deadline queue by shop and due time, history by shop and job, and a unique lookup for link digests. Confirm the indexes are useful on representative synthetic data before increasing database capacity.
- Limit link exchanges and quote submissions across app instances. Rate-limit by action and caller, with an additional job or shop limit once the job or shop can be safely resolved. Return a retry hint for throttled requests. For AI drafting, set a short timeout and per-shop usage limits so provider delays and bursts leave the core repair workflow available.

### When to add capacity

| Observed constraint | Next change |
| --- | --- |
| Dashboard p95 latency or database connection pressure grows during normal shop traffic | Inspect slow queries and lock waits, check indexes and the cursor queries, then adjust connection pooling or increase primary capacity. |
| Report queries compete with repair requests after query tuning | Move lag-tolerant reporting to a read replica or scheduled rollup. Keep authorization-sensitive and read-after-write paths on the primary. [Supabase read replicas](https://supabase.com/docs/guides/platform/read-replicas) |
| Future receipt generation or notifications would keep responses open or need retries | Add a durable queue and a bounded worker. Enqueue from the same transaction as the business event. Workers deduplicate side effects, retry with backoff, and surface exhausted failures for review. [Supabase Queues](https://supabase.com/docs/guides/queues) |
| Latency from a new market remains high after tuning | Measure browser-to-app and app-to-database latency separately. Consider a regional deployment and per-shop regional placement only when traffic or residency requirements justify that operational cost. |

### Operational checks

Measure request volume, p95 server latency, and unexpected errors by route. Track database CPU, connections, slow queries, lock waits, and rate-limit counts. Keep credentials and customer data out of telemetry. Use the pilot to establish a baseline. Start with a synthetic staging exercise covering 20 shops, 20,000 jobs, and 25 concurrent users across tracking reads and staff actions. Treat p95 server latency under 500 ms for tracking reads and under 1 s for staff reads and writes, with fewer than 1% unexpected errors, as initial targets to validate and refine. Record actual results and test conditions. Agree on recovery time and acceptable data loss with the shop before production, then verify them with the existing restore drill.

## Visual direction

Use the typography, whitespace, and focused calls to action of Apple's product pages as inspiration. Give the tracker its own look with a warm off-white canvas, ink text, a deep violet accent, and a repair timeline as the page's focal point. Use the shop's name in the header and keep navigation short. [Apple homepage](https://www.apple.com/)

| Design element | Pilot direction |
| --- | --- |
| Color | Canvas `#F7F6F3`, cards `#FFFFFF`, main text `#191822`, secondary text `#595768`, and primary buttons with white text on `#5337B8`. |
| Typography | System sans serif. Use a 32–48 px customer status headline, 16 px customer body text, and tabular numerals for quote totals. |
| Layout | Use a 24 px page gutter where space permits. Cap the customer view at 880 px and use simple cards with a 20 px radius. |
| Interaction | Give buttons at least a 44 px hit area and an obvious keyboard focus ring. Use short transitions and respect reduced-motion settings. |

### Customer tracking

Lead with the actual state, such as **Your repair is underway** or **Ready for pickup**. Use a single-column layout on phones and a two-column layout on wide screens. Put a pending quote before the timeline in both reading and visual order. Once a decision is recorded, lead with progress. Place shop updates below the quote and timeline. Show the scope and total beside the **Approve quote** and **Decline** actions. Use a vertical progress timeline with text labels and a clearly marked current step. For unavailable links, display a short message asking the customer to contact the shop for a new link.

### Staff dashboard

Start with **Repairs**, a status filter, and a prominent **New repair** button. Show a compact table on desktop and stacked job summaries on phones. Each summary shows the device and repair state. Put the current status and available next action at the top of the job detail. Group the quote, customer link, and job history beneath it. Clearly label staff-only notes and customer-facing updates where staff enter or review them.

### Animation

Use **Motion for React** in small Client Components for the mobile staff drawer, the customer timeline's current-step highlight, and the quote confirmation. Use CSS for button hover and press feedback. Aim for 120–240 ms, with small movements and opacity changes. Keep the status headline, quote total, and actions visible immediately. Show confirmation only after the server accepts the decision and announce it with a status message. Keyboard focus and form handling must work independently of animation. Honor the system reduced-motion preference with immediate state changes. [Motion for Next.js](https://motion.dev/docs/react-installation#nextjs) · [Reduced-motion guidance](https://motion.dev/docs/react-accessibility)

### Accessibility and responsive checks

Check the customer quote and staff job list at 320 px and 1280 px viewport widths. Keep all actions reachable with a keyboard, use text as well as color to identify states, and provide at least 4.5:1 contrast for normal text. Check pending, approved, ready-for-pickup, and unavailable-link views for readable copy and an obvious next action. [W3C contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)

## Security requirements

### Staff access

- Invite individual staff accounts and require authenticator-app MFA before granting access to shop data. Enforce the required authentication assurance level in the server and database policies backing staff access.
- Give the owner membership management and give staff repair operations. Check active membership and permissions on server reads and writes. Use deny-by-default row-level security for shop-owned tables, including membership checks so removing access takes effect on the next request.
- Use request-scoped authenticated database access for routine staff queries. Restrict any elevated credentials to server-only operations. Keep direct anonymous access to repair tables disabled. For changes that require a history entry, use a database operation that commits the change and its history entry together, and block direct writes that would bypass it.

### Customer links and quote decisions

- Treat possession of a link as authorization for that job's customer view and quote response. Label the audit actor as a link holder. The pilot uses this lightweight approval model, so forwarded links confer the same access until revoked or expired.
- Generate tokens from at least 32 cryptographically random bytes and store only a digest. Default to 30 days from issue, with staff reissue and immediate revocation. Reissue invalidates the prior link. Recheck expiry and revocation on every protected read and write.
- Put the token in the share link's URL fragment to keep it out of request URLs. Exchange it with a same-origin POST for an HttpOnly, Secure, SameSite cookie scoped to the job route, then remove the fragment. Keep token and cookie values out of request-body logs, telemetry, and errors.
- Return only the status, approved customer-facing messages, current customer-facing quote details, and active next-update date when set. Keep contact information, internal notes, commitment history, and identifiers such as IMEIs out of the response. Serve the customer pages and responses with private no-store caching, no-referrer, and no third-party scripts on the tracking page.
- Accept a quote decision only through an explicit same-origin POST. Validate the input and verify the link, job, current quote version, and pending decision in the same database transaction as the decision and audit event. Repeated identical submissions have one effect. Reject stale or conflicting decisions.
- Check origin and use the framework's CSRF protection or an equivalent token check for cookie-authenticated writes. Apply shared rate limits to public link exchanges and quote decisions. Return a generic response for invalid, expired, and revoked links.

### Data, deployment, and AI

- Collect only contact and device information needed for the repair. Exclude device unlock codes and serial identifiers from pilot intake. Agree on a retention period with the pilot shop, measured from job closure, and let the owner delete customer identifiers and contact details when that period ends.
- Use HTTPS, keep secrets in server-side environment variables, and isolate previews from production data and credentials. Use versioned SQL migrations, lockfile-based installs, dependency scanning, and a verified database backup and restore path before using real customer data.
- Record membership changes, link issue and revocation, quote decisions, and status changes with timestamps and actor identifiers. Keep audit records separate from operational request logs. Exclude credentials, session data, contact details, and raw AI prompts from operational logs.
- Add AI message drafting after the core workflow. An authorized staff member invokes it. Send the model an allowlist of structured fields such as status and language. Exclude customer identifiers, contact details, tracking links, internal notes, and free-form customer input. Use the Responses API with application-state storage disabled and verify provider retention settings before rollout. Give the model no tools for sending messages or changing records. Show the output as plain text for staff review. A model error leaves manual messaging available.

## Pilot acceptance checks

- Staff from a second seeded shop cannot read or change the first shop's data through the app or the database API. A removed member or a session below the required MFA level cannot access staff data.
- An anonymous request cannot read repair data directly. Expired and revoked links, including cookies exchanged before revocation, cannot read or approve a quote. A valid link exposes only the allowed fields.
- A link preview or page refresh cannot approve a quote. A quote revision invalidates an older approval form. Concurrent submissions produce exactly one decision and one audit event.
- The tracking page shows the active update deadline in the shop's time zone. The staff views separate today's remaining deadlines from overdue commitments. Publishing an update resolves the commitment, and a late reschedule cannot erase a missed deadline.
- Customer responses are uncached. Access tokens, contact details, and raw prompts are absent from operational logs. Preview deployments use synthetic data.
- AI inputs omit private fields. Staff can edit the draft, and the repair workflow works when the model call fails.

## References

- [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) and [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa)
- [Next.js data security](https://nextjs.org/docs/app/guides/data-security)
- [OWASP token handling guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html), [CSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html), and [logging guidance](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)
- [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data)
