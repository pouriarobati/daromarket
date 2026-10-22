# UI/UX audit remediation — 2026-10-22

## Scope and evidence

Owner request: fix the findings in the supplied `ui-ux-audit-2026-10-22/report.md` and `report.html`. The original report describes 34 findings on local revision `be67792`, with 103 accepted images. Its screenshots, recommendations and local simulator results are evidence for that environment, not production acceptance or permission to invent product/medical content.

The supplied Markdown report is preserved unchanged; SHA-256: `3a9cd74768dace639c15b47c2625b3ffbeefd3e28e59b3a531e5288544c3113d`.

Implementation baseline: clean local/published main `d4373c8`; branch/worktree `fix/ui-ux-audit-20261022` / `D:/Daromarket/worktrees/ui-ux-audit-20261022`. Existing independent worktrees are preserved. The previously prepared footer/login change `8a7f8b2` is incorporated as `53f6404`, retaining its authorship and tests.

Graphify was consulted first. Both repositories were queryable, with the graph indexed at `e41f089`; file neighbors, definitions and linked tests were checked against current local source because the index predates this baseline. Name-only test matches were not treated as runtime coverage.

## Findings disposition

| Finding | Implementation / remaining source requirement |
| --- | --- |
| UX-01 | Compact header navigation remains available from 40rem until the desktop layout. New browser assertions cover 767/768/1023/1024/1440px. |
| UX-02 | Desktop footer reveals its links using supported details-content styling, with usable disclosure fallback in other engines. |
| UX-03 | Checkout uses localized constraint feedback, inline field messages, invalid-field association and centered focus/scroll; no native English validation bubble. |
| UX-04 | Login uses shared controls and validates/normalizes Iranian mobile digits before requesting OTP. Persian/Arabic OTP digits are accepted. |
| UX-05 | Category roots retain direct links; child lists use named, keyboard-operable disclosures. All published/cyclic/orphan categories remain reachable. |
| UX-06 | Mobile golden-row lead art is narrower and reveals more product content. Authoritative campaign/stock calculation is unchanged. **Merchandising data remains:** the operator must choose eligible products and the existing minimum-discount rule; the UI cannot manufacture a discount or silently redefine a manually curated collection by its title. |
| UX-07 | Products without a published body show a clear information gap and the real pharmacy contact. **Content remains:** composition, usage and warnings require an approved product source and qualified review; none is generated from a product name. |
| UX-08 | Unavailable purchase areas link to available-product search and, when present, the actual related-product section. The previously disabled restock rollout is preserved. |
| UX-09 | No-results search only offers filter reset when a filter is active; otherwise it links to the product search entry. |
| UX-10 | Province and city options sort using Persian collation; reference IDs and rows are preserved. Saved addresses round-trip canonical location IDs. Numbered locality meanings remain a reference-data/provider question, not an inferred merge or deletion. |
| UX-11 | Imported articles gain a heading TOC without changing sanitized source HTML. Only the established legacy product-search URL form maps to current internal search; other legacy links are preserved. |
| UX-12 | Mobile filter sheets have an explicit close button with a touch target and accessible name, restoring focus to the opener. |
| UX-13 | Banner links use the supplied title/alt as their name and expose the supplied title as readable text. **Content remains:** generic source titles/alt must be replaced with approved, banner-specific wording; code cannot infer medical or promotional claims from the raster. |
| UX-14 | Purchase-step names are consistent across layouts and system step numbers use Persian presentation. Source product names, SKU codes and references are retained verbatim. |
| UX-15 | Signed-in checkout offers stored addresses and account contact details, with an explicit new-address option and editable fields. Late account reads do not silently replace typed form values. |
| UX-16 | Account orders link to their checkout receipt/payment continuation. Read-only server authorization accepts a valid active customer session only for its own order; guest recovery proof remains independently checked. |
| UX-17 | Protected Admin order detail exposes the immutable delivery snapshot beside recipient contact. |
| UX-18 | Manual-weight-review shipping remains explicitly separately payable on Admin and recovered receipts; stored zero is not presented as free delivery. |
| UX-19 | Receipts include total, delivery address, immutable order lines after recovery, captured provider when known, shipment status and an account tracking action. |
| UX-20 | An unpaid receipt explains unavailable payment methods and the account/support continuation path. Providers remain disabled according to environment configuration. |
| UX-21 | Quick PDP reserves an opaque, non-scrolling control area above its scrolling content. |
| UX-22 | Address editing uses the existing versioned PUT contract. The large empty invitation is hidden while the address form is open. |
| UX-23 | Profile save uses the shared button, pending state and adjacent live status. |
| UX-24 | Account wishlist cards use an account-width-aware grid and bounded media/text sizes. |
| UX-25 | Product bulk tools are collapsed behind a disclosure, keeping routine search/results above them. Existing optional editor sections remain available. |
| UX-26 | Shared payment/registration states are localized; payment amounts display in Toman and provider help describes the actual verification workflow. Catalog introductions reflect the selected section. |
| UX-27 | Operational summary and diagnostic cards share responsive grid, label/value spacing and existing theme styling. |
| UX-28 | Tables preserve horizontal scrolling, consistent cell spacing and long-reference wrapping while retaining existing density controls. |
| UX-29 | Notifications with an Order resource link to that order; historical loop errors without a resource link to operations. Exact historical job IDs cannot be reconstructed from alerts that never stored one. |
| UX-30 | Order notes capture the form before awaiting the request, retain drafts on failure and show local pending/success/permission feedback. The same invalid async event access in transition/cancellation forms is corrected. |
| UX-31 | Campaign effective phase is primary; enabled/draft/retired configuration is secondary and explicitly labeled. |
| UX-32 | Landing lists show an explicit empty state alongside the existing permission-gated create action. |
| UX-33 | Shipment search/status filtering executes before Order pagination in the service. Tracking/provider/order references are searched across the result set, with filter-scoped cursors and stale-response protection. |
| UX-34 | The Admin drawer has an explicitly named close button and suitable touch target. |

## Contracts, privacy and compatibility

- Additive optional response fields expose canonical saved-address IDs, Admin delivery snapshots and customer receipt details. No migration or existing data rewrite is required.
- Checkout-result access verifies customer session revocation, absolute/idle expiry, profile/principal activity and exact order ownership. Staff cookies cannot authorize customer reads. Existing missing/forged/expired/revoked guest-proof checks remain.
- The customer receipt contains commerce snapshots, not Admin notes or provider references. No PII, OTP, cookie, credential or full payment payload is added to logs.
- Shipment SQL remains parameterized and page-bounded. Shipment-owned filtering is exported by the Shipping module; Order owns pagination, and the HTTP cursor includes the applied shipment filters.
- Failed checkout-start retries retain the same in-memory idempotency key for the same request. No personal form values are persisted to browser storage.
- Cancelled orders do not expose payment continuation controls, and the Payment application rejects a new attempt after cancellation. A rollback-isolated integration assertion covers this boundary while preserving late-capture reconciliation.

## Security gate discovered during validation

The first complete check passed through formatting but failed its audit gate on the newly reported Low advisory [GHSA-389g-gv7q-r4x8](https://github.com/advisories/GHSA-389g-gv7q-r4x8). Fastify is pinned from 5.12.5 to the published patched 5.12.6. A narrowly scoped `@nestjs/platform-fastify@12.1.3>fastify` override keeps the direct and adapter instances identical; TypeScript and Nest versions are unchanged. Normal install and a second frozen-lockfile install pass. The audit gate is retained.

## Validation and release

Full local `pnpm check`: **PASS**, pinned Windows Node 24.21.0 / pnpm 12.3.4. The initial audit failure and a test-fixture correction are retained in local logs rather than relabeled successful. The late-capture fixture now starts its attempt while payable, cancels/expires the order afterwards, and verifies that the delayed provider result still reaches reconciliation. A new attempt after cancellation is separately rejected.

- Contracts, architecture/import/environment lint, typecheck, build and formatting pass.
- Unit suites: tooling 8, client 2, API 149, Storefront 152, Admin 40, script tests 104; **455 passed**, one pre-existing Linux-only test skips Windows.
- Integration: **36/36** pass, including receipt snapshots, foreign-customer denial, own-customer recovery without a guest proof, saved-address IDs, revoked-session denial, global shipment filtering and cancellation/payment behavior. Clean/upgrade/replay/application-boot migration validation passes in an isolated namespace. No new application migration is introduced.
- The existing commerce browser E2E passes on pinned Chromium **156.0.8078.4**. Admin browser tests pass **27/27**, including note success after asynchronous submission and permission failure preserving the draft.
- New `pnpm test:ux:audit` passes four interaction/layout groups against the real built Storefront with loopback-only synthetic DTO transport: five tablet/desktop widths, 320px scrolled Quick PDP and filter close, localized visible checkout errors/saved-address/retry keys, and versioned address editing that preserves unchanged coordinates. It is part of `pnpm check`.
- Existing foundation accessibility checks pass their **14-viewport** scope. This is not a claim of complete assistive-technology/device/cross-engine coverage or human-approved pixels.
- Final dependency audit: **no known vulnerabilities**. The built Admin entry remains within the existing 450 KiB budget.

Screenshots and JSON evidence are generated under ignored `test-results/ui-ux-audit`; validation logs and the eventual two-remote/local-preview release receipt are retained under ignored `.local`. The older standalone `test-storefront-shell.mjs` is not counted as a passing gate: its historical content-sitemap fixture and Home-heading assertions are out of date. Its original file is preserved; the new focused browser gate supplies current remediation evidence.

How to verify: use the pinned runtime, a frozen install and the documented isolated local environment, then run `pnpm check` and `python scripts/validate-repository.py`. To rerun only the focused browser gate, build the workspaces/Storefront and compile the Storefront test fixtures first, then run `pnpm test:ux:audit`.

No production deployment, real payment, live carrier registration, launch-gate closure or human visual approval is claimed. The content/merchandising/reference requirements in UX-06/07/10/13 remain explicit and must not be represented as fabricated source facts.
