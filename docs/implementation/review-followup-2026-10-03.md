# Review follow-up — 2026-10-03

Status: implemented and validated (PASS), 2026-10-03. Implementation merge `05e6dea` was pushed to `origin/main`; this subsequent documentation update records publication. No production deployment was performed.

## Scope and integration

The user authorized implementation of the review findings and updating AGENTS.md. Work started at `7399968` and was reconciled with main at `985b1c7`. Existing main implementations for Cart media, quantity controls, badge, PLP/mobile discovery and URL-preserved filter state are retained; duplicate implementations were removed. This is not production deployment approval or closure of the launch blockers.

## Correctness and architecture

- Cart uses Promotion's existing effective-price policy, including exact IRR rounding and campaign selection, at the same evaluation instant as base pricing. Net line prices and net merchandise subtotal are snapshotted into Checkout and Order. The existing `discountIrr` remains an additional order-level deduction (zero currently), not a second application of the line discount. Zero additional discount is omitted from the summary.
- Campaign identity/effect/window enter the cart fingerprint. A retired, changed or expired effective campaign invalidates an old quote at order creation; historical order amounts stay immutable. No new tax or campaign stacking policy is invented.
- An inactive cart gets a replacement token derived from the original token and creation request's idempotency key. Concurrent creation uses the unique token constraint with conflict-safe insertion. Active-cart checks remain in mutations.
- HTTP replay proves token ownership before looking up idempotency, without requiring the owned cart to remain active. Successful order retries return the committed order; another cart or absent token cannot retrieve it.
- The validated Cart/Checkout mutation dispatcher is extracted from the large HTTP registration file. Transaction ownership, origin checks, authorization, idempotency and domain ownership remain unchanged.
- Job and audit list projections are fetched in the page query rather than once per row. Audit searches continue to record their access purpose.

## Privacy

New search-event ingestion retains only a fixed `[redacted]` label, result state/count and an empty filter object. The browser sends no query/filter text. Aggregate search counts continue; new term-level reports intentionally have no terms to rank, and the sentinel is excluded from term reports.

General Storefront analytics strips URL queries/fragments on ingestion and accepts only bounded numeric counts, exact monetary strings, UUID references and enumerated funnel steps. The browser uses pathname only. Unrestricted label/context properties are not persisted. These changes do not claim that all historical analytics is anonymous: existing records are preserved, and historical redaction/retention policy and any purge need a separately reviewed migration. No personal data deletion was performed.

## Product behavior and rollout

Main's existing Cart image/count/quantity UI is reused. Shared Cart reads now coalesce, do not create a cart on browsing, and cannot overwrite a newer mutation with an old response. The header refreshes on focus/pageshow; a completed order clears the visible cart state. Cart form mutations disable other line controls while pending.

Shipping options already show cost and ETA before order confirmation. Existing PLP state remains URL-based; its responsive discovery work is preserved rather than rebuilt.

`DARO_STOREFRONT_CART_QUANTITY_CONTROLS=true|false` is a first-party, server-validated deployment toggle, default true. Only the boolean reaches React context. False restores the add-button presentation while preserving cart contents and server validation. There is no query-string override, random cohort assignment or active A/B test. This is a bounded foundation, not completion of the entire SF-BL-002 framework.

Proposed experiment: inline quantity controls versus the existing add button. Primary metric: completed orders per eligible session; secondary: cart-to-checkout progression; guardrails: cart mutation failures, stale-version conflicts and mobile interaction latency. Eligibility, exposure event, cohort persistence, sample size and stopping rule must be fixed before enabling an experiment. Existing analytics does not yet establish an exposure denominator; do not report uplift from it.

## Validation

Completion checklist against the review (implementation, not production acceptance):

| Review item | Disposition |
| --- | --- |
| Effective campaign price in Cart/Checkout/Order | Implemented; real API regression asserts identical amounts and rejects retired-campaign quotes |
| Next cart after order | Implemented; real API regression creates and adds to a different active cart |
| Lost successful order response | Implemented; owner-scoped replay regression, plus browser response-loss scenario |
| Search privacy | New ingestion/browser minimization implemented; historical records explicitly preserved |
| Job/Audit N+1 | Implemented; SQL count invariant tested for page sizes 1 and 25 |
| Large commerce HTTP file | Cart mutation dispatcher extracted without moving domain ownership |
| Cart badge, images and inline quantities | Main's implementation integrated; stale-read and completion synchronization hardened |
| Mobile PLP and filter persistence | Main's responsive discovery and URL-state implementation integrated; existing PLP/Search tests retained |
| Shipping cost and ETA before order | Existing authoritative shipping-selection flow retained and covered by commerce tests |
| Feature flags and product experiments | Presentation kill switch implemented; experiment design documented, no live experiment or claim of full SF-BL-002 completion |

Pinned Node 24.21.0 and pnpm 12.3.4; frozen-lockfile installs passed on Windows and Linux. The official Linux validation image completed `pnpm check` with exit 0: lint, typecheck, unit tests (tooling 7, client 2, API 23, Storefront 63, Admin 5), integration 11/11, migration guards, all application builds, browser E2E, format and audit (no known vulnerabilities). Repository integrity passed: 246 Markdown files, 2400 links and 147 API paths.

The final integration fixture measured PDP P95 8.9 ms and PLP P95 9.7 ms, with 26 SQL statements for both 1 and 24 products. These are local fixture results, not production SLO evidence. Windows compilation/typecheck passed but standalone packaging hit OS symlink EPERM; the supported Linux production build passed without vendor or security workarounds. Migrations 0028/0029 arrived from main; formatting preserved their SQL literal bytes. OpenAPI formatting preserves main's parsed schema.

The E2E harness was reconciled with main's visible accordion controls, current accessible names and sticky/primary cart controls. Streamed not-found responses must remain noindex and contain neither PDP nor product JSON-LD. No test was skipped. Browser order-response-loss coverage commits the order, aborts its response, retries and asserts the identical order.

Added regression coverage: PDP/Cart/Order promotion consistency; campaign retirement invalidating a quote; successful order replay with ownership enforcement; starting the next cart; redacted search storage; constant Job/Audit query count across page sizes; stale read versus cart mutation; feature toggle validation. Browser coverage extends the existing real-commerce flow with quantity/badge synchronization and mobile Cart media/overflow checks.

No production credentials, real payment capture, destructive data reset, or production migration is performed. The final browser run used pinned Linux Playwright Chromium 153.0.8010.12. Cross-engine, real-device, assistive-technology and human pixel approval are not established.

## Completion recheck ? 2026-10-04

Published to `origin/main` as `2251605`; this documentation update follows the successful push.

Remote main was verified at `44c2d0c`, matching the clean local checkout. A remaining recovery gap was found in shared SKU quantity mutations: a committed mutation with a lost response left the visible cart stale. All mutation failures now trigger an authoritative read, without replaying the mutation. An existing pending read is drained first so recovery does not reuse a pre-mutation request. Recovery failure preserves the last confirmed cart and original error.

Pinned Node 24.21.0 and pnpm 12.3.4 were verified. Storefront tests passed 65/65, including lost-response reconciliation and unavailable-recovery regressions; Storefront lint, typecheck, changed-code formatting and repository integrity passed. The sandbox initially denied Node test-worker spawning (EPERM); the unchanged test command passed with approved execution outside that sandbox. No database/API contract changed. The previous complete Linux gate remains dated 2026-10-03; this bounded follow-up does not claim a new full-system gate.

The original correctness/privacy/query fixes and their publication were confirmed. The full SF-BL-002 assignment/exposure framework is still a separate incomplete backlog item; no active experiment, historical-data purge, ranking formula or production deployment is claimed by this recheck.
