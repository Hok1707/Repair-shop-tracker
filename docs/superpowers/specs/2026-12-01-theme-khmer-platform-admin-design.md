# Dark mode, Khmer, and platform administration

## Scope

Add System, Light, and Dark theme options and an English and Khmer language switch. Localize the landing page, authentication, staff dashboard, repair forms, team management, customer tracking, and platform administration. Translate interface text, status labels, and validation messages. Preserve the language of text written by staff or customers.

## Approach

Ship the theme and language work before platform administration. Use shared CSS color tokens and a typed English and Khmer message catalog. Store theme and language preferences in browser cookies so the server can render the chosen language and theme on the first response. System theme follows the device preference. Set the document language to `en` or `km`, use a Khmer-capable font fallback, and format dates, numbers, and currency for the selected locale while keeping the shop's time zone.

A separate platform role keeps administration independent from shop membership. Extending the existing owner role would give a shop-scoped role platform-wide meaning. Use a separate role and dedicated database functions for the platform dashboard.

## Platform dashboard

- Require a verified session and MFA for dashboard reads and writes. Provision platform administrators through an explicit operator action.
- Show shop names, active or suspended state, active membership counts, and aggregate repair counts. Exclude individual repair records, customer identities and contact details, staff notes, quotes, and tracking links from every platform response.
- Allow administrators to suspend and reactivate a shop with confirmation. Record the action, administrator, shop, and timestamp. Preserve shop records during suspension.
- Enforce suspension at the database boundary. Suspended shops cannot perform staff operations or serve customer tracking and quote actions until reactivated. Reactivation restores access for existing links that are still valid. Use dedicated platform administrator accounts and deny them access to shop repair routes and staff data.

## Security hardening

- Keep the existing shared PostgreSQL limits for tracking-link exchange and quote decisions. Add limits for sign-in attempts, tracking reads, link creation, and platform-admin writes. Use separate limits by action, caller, and authorized shop or job where applicable. Check caller limits before resource lookup and apply resource limits after authorization. Use the trusted deployment proxy for caller identity.
- Use account and caller throttling for sign-in alongside Supabase Auth's limits. Keep failed sign-in responses generic. Return HTTP 429 with `Retry-After` from rate-limited routes and give server-action forms a retry message. Block sensitive writes if the rate-limit check is unavailable.
- Keep authorization checks in the database. Require same-origin protection on writes, server-only service credentials, and private no-store responses on authenticated and tracking routes. Return the same generic unavailable response for suspended, expired, and revoked links.
- Audit suspension, reactivation, and platform-role changes. Track denied platform actions and rate-limit hits without logging passwords, session cookies, contact details, or tracking tokens. Verify that a platform administrator with a legacy shop membership still cannot access staff repair data.

## WhatsApp sharing

- Start with staff-initiated sharing from the repair page. Provide a preview in English or Khmer with a short update and a private tracking link. Staff choose the recipient and send from their own WhatsApp app.
- Copy the preview and open WhatsApp separately. Keep tracking tokens out of third-party URL query strings, analytics, server logs, and previews. Share only the message the staff member reviewed. Exclude staff notes, customer contact records, and payment details from the default draft.
- Keep provider API automation out of this first version. Automated delivery would require provider setup, recipient consent, and delivery controls.

## Verification

- Theme and language persist across navigation and reload. Verify the first render, system theme changes, readable contrast, keyboard controls, and Khmer wrapping at mobile and desktop widths.
- Compare both message catalogs for missing keys. Verify the main staff and customer flows in English and Khmer, including locale-aware amounts and dates.
- Verify platform access with active MFA, deny non-platform users, and confirm no repair or customer data appears in platform responses. Verify suspension blocks new staff and customer requests, reactivation restores the workflows, and both changes are audited.
- Verify throttle boundaries and retry behavior, isolation between shops, and recovery after the limit window. Use synthetic jobs to verify share text in both languages, copy fallback, and that opening the preview sends nothing.

## References

- [OWASP authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [WhatsApp linking guide](https://faq.whatsapp.com/425247423114725/)
