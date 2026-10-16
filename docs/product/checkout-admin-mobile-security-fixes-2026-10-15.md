# 2026-10-15 — Admin, Checkout, Shipping, Mobile & Session Remediation

Status: **Owner-requested remediation backlog. Implementation and production acceptance not yet verified.**
Scope: Eight issues from the owner on 2026-10-15. Do not mistake a recorded task for a deployed fix.

## Decisions and supersession

- **Admin RTL:** Latest owner instruction requires the Admin sidebar on the **right**. This supersedes the 2026-10-11 council's _left-sidebar_ entry. Preserve the existing table-first domain IA, permissions, navigation labels, focus order, and mobile access.
- **Mobile navigation:** Latest owner instruction prefers a **flat** five-destination mobile bar **without a raised semicircular notch**. This supersedes the 2026-10-11 council's raised center-logo presentation, not its five destinations or RTL order.
- **Shipping:** Tapin remains the authority for provider-owned service availability, city coverage, quotes and supported delivery options. Admin retains enable/disable, ordering and approved merchant-facing presentation policies. Do not overwrite those merchant preferences during provider synchronization. Treat Tipax capabilities/ownership as provider-specific until validated.
- **Session exposure:** Request/response troubleshooting must use redacted Curl/log artifacts. Leaked tokens already copied outside the application cannot be made safe merely by changing log formatting.

## Remediation matrix (all OPEN)

| ID        | Priority          | Domain / accountable roles                            | Definition of done                                                                                                                                                                                                                                     |
| --------- | ----------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| DM-FIX-01 | P0                | Admin shell; Admin FE + UX/AX                         | On desktop and mobile, sidebar renders on right with correct RTL, drawer overlay, scroll/focus/keyboard behavior; no route or RBAC regression.                                                                                                         |
| DM-FIX-02 | P1                | Admin Design System; Design + Admin FE + QA           | Compare actual Admin pages against accepted visual baseline, restore typography/spacing/tables/forms/feedback and document screenshot + accessibility evidence; do not blindly overwrite styles.                                                       |
| DM-FIX-03 | P1                | Shipping/Provider Sync; Backend + Admin + Fulfillment | Remove editing for fields owned by Tapin; retain safe per-method merchant toggles/order/overrides allowed by business policy; sync never resets those fields; cover zero/unsupported-city/failing-provider cases.                                      |
| DM-FIX-04 | P0                | Checkout + Shipping; Backend + QA                     | Reproduce GET /api/checkout/{id}/shipping-options with a fresh owned Checkout, distinguish missing session/cart, invalid attempt, unavailable address, disabled method and provider failure. Correct only verified cause and assert safe status codes. |
| DM-FIX-05 | P0                | Checkout + Order; Backend + QA                        | Reproduce GET /api/checkout/{id}/result with valid recovery proof after an order, plus absent/expired/revoked/foreign proof; preserve authoritative order result and payment state; prevent cross-customer disclosures.                                |
| DM-FIX-06 | P1                | Storefront shell; Frontend + UX/AX                    | Flat RTL five-destination bottom nav (categories, cart, Daromarket home, blog, account) with approved logo, 44px targets, active states, safe-area and no CTA collision at 320/375/390/430px.                                                          |
| DM-FIX-07 | P1                | Cart + Storefront; FE + QA                            | Mobile sticky basket summary appears only for nonempty cart; updates count/total from authoritative cart state after add/change/remove; never obstructs bottom navigation, PLP sheet or PDP checkout CTA; handles errors and loading.                  |
| DM-SEC-08 | **P0 (security)** | Identity + Checkout + API + SRE                       | Prevent exposed session/cookie reuse; redact sensitive request artifacts; implement bounded, server-enforced Checkout recovery proof lifecycle and revocation; demonstrate negative tests and incident runbook.                                        |

## DM-SEC-08 — security remediation requirements

**Observed 2026-10-15:**

- Request examples in the discussion contain real-looking staff, anonymous-cart and checkout-recovery cookies. **Treat those values as exposed credentials**, not safe test fixtures. Never copy their contents into this repository, command logs, tickets, analytics or tests.
- The current structured API logger in `apps/api/src/foundation/logging.ts` uses an allowlist of fields, not arbitrary request headers. **No demonstrated general API logger leak**; verify reverse-proxy, process, exception, APM and frontend logging separately.
- `apps/api/src/modules/checkout/application.ts` currently constructs checkout recovery proof deterministically from the server key and attempt ID, and `getCheckoutOrderResult` checks proof and order state but **does not check a server-side recovery expiration/revocation record**. This warrants a targeted fix rather than merely adding Cookie `Max-Age`.

**Required delivery:**

1. Define a recovery-proof lifecycle (opaque random proof, hashed persistence, explicit expiry, revocation, bounded replay policy) and its migration/compatibility plan; preserve secure HttpOnly/SameSite/Secure handling. Define the approved result-view lifetime with Product and Support instead of silently choosing one.
2. Add ability to invalidate the leaked **local** staff/customer sessions and recovery proof(s), with authorization, audit attribution, scoped revocation and a documented operator workflow. Revoking a cookie browser-side only is insufficient; avoid bulk key rotation that signs out unrelated customers without approval. Never access or mutate real production data by default.
3. Scrub `Cookie`, `Set-Cookie`, `Authorization`, `X-CSRF-Token`, provider tokens and query-string credentials in shared Curl, issue templates, diagnostics, reverse proxy and telemetry. Ensure redaction is applied before persistence/export, not only at display time.
4. Separate checkout proof authorization from staff access; a staff cookie never authorizes customer order-result reads. Return non-enumerating errors; require cart ownership for mutable checkout/shipping routes.
5. Negative tests: absent/wrong/expired/revoked/replayed proof, different attempt/customer, cookie tampering, same-browser retry and gateway callback/result refresh, plus logs failing to expose secret values.
6. Incident response: identify affected environments, rotate/revoke scoped credentials, check relevant audit logs for misuse, and run checkout/payment regression tests before release. A chat transcript's historical text cannot be retroactively sanitized through a code patch.

**Acceptance / release gate:** Tests with seeded local attempts demonstrate server-side revocation and expiry, zero raw credential values in exported diagnostics, no unauthorized order-result disclosure, and no payment-provider callback or order-read regression. Security reviewer and owner sign off on session lifetime and migration. **No claim of completion until evidence is attached.**

## Implementation progress, 2026-10-15

- **DM-FIX-01:** Right-docked RTL Admin sidebar and accessible right mobile drawer implemented and authenticated browser-tested in commit `2ba5e1a`. Functional shell/AX tests pass. Final page-by-page design golden review belongs to DM-FIX-02 and is still open.
- **DM-FIX-06:** Flat five-destination bottom nav implemented locally with Chrome E2E at 320/375/390/430px and 125 storefront unit tests passing. See `docs/testing/flat-mobile-navigation-2026-10-15.md` for the code, updated tests, trade-offs and evidence. Physical safe-area and cross-page cart/checkout CTA review remain for owner visual acceptance.
- **DM-FIX-04/05 and DM-SEC-08 (local recovery/security slice):** Isolated new-checkout tests now confirm authorized Shipping Options (including a configured zero-cost local shipping rate), successful committed order result, missing/foreign/invalid Cookie rejection, server-side recovery-proof expiry and revocation, and no-store GET responses. See [Checkout Recovery Proof](../security/checkout-recovery-proof-2026-10-15.md). These tasks remain **OPEN for Production** until guest-access lifetime, old-cookie migration, PSP returns, incident response and provider failures are signed off. Do not reuse previously shared Curl cookies.
- **DM-FIX-02:** OPEN for page-by-page visual baseline and accessibility review.
- **DM-FIX-03 (2026-10-16 Admin UX slice):** Provider Service status switches are the default primary controls; technical Rule editing is collapsed into permission-protected Advanced Settings, with provider/zone-rule readiness information and an explicit warning that a service enabled without an active local Rate/Zone will not appear in Checkout. Admin typecheck, lint and focused UI tests PASS. **Full provider-driven auto population remains OPEN:** the Backend still needs Shipping Zone/Rate/Method links and provider-specific Post/Tipax registration configuration; Tapin quote pricing alone does not generate these. Do not delete legacy Rule endpoints/config or claim that Tapin supplies business ETA, merchandising text or operational overrides without verified provider contracts. Provider integration and Production launch readiness are not established by this UI slice.
- **DM-FIX-07 (2026-10-16 Storefront implementation):** A mobile-only Sticky Basket reads the authoritative shared Cart state, appears after a confirmed nonempty Cart, updates on quantity/change/removal, shows IRR-to-Toman subtotal and routes to the Cart for checkout/issues. It is absent on Cart/Checkout/Account/Blog and on PDP (which already has a fixed purchase bar), and protected by a lower z-layer than mobile modal sheets, with document bottom spacing above the flat nav and safe area. Local source-contract/navigation/cart unit checks (8/8) and Storefront typecheck PASS; cross-browser and real-device cart/Quick PDP collision acceptance remains OPEN until captured. No provider or Production acceptance is inferred.

## Current evidence and limitations

- Direct unauthenticated local requests to both routes returned HTTP 404 `ResourceNotFound` on 2026-10-15. The same error is used for intentionally unauthorized/missing resources; this alone does **not** establish missing HTTP routes or the true failure reported with authenticated browser cookies.
- Existing credentials from the user's Curl must not be replayed in unattended tests or pasted into tickets; use fresh disposable local sessions.
- No fix, validation, production revocation, provider operation, deployment or merge is implied by this scope document.
