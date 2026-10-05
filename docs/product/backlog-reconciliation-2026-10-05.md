# Daromarket Backlog Reconciliation — 2026-10-05

This document is the current reconciliation layer over the repository, Product backlog, implementation evidence, launch-blocker registry and branch/worktree state. Historical phase notes remain useful evidence but are not treated as the current backlog when later implementation has superseded them.

Baseline inspected before this documentation branch: `main` / `origin/main` at `9953031` (`feat(account): add reorder buy again`) with a clean working tree.

## Status semantics

- **Done:** implemented in `main` for the currently approved scope with repository evidence.
- **Partial:** a meaningful bounded implementation exists, but the approved/requested scope still has a remaining slice.
- **Blocked:** further implementation or activation requires authoritative business/provider/source/environment evidence that the repository must not invent.
- **Not Started:** a confirmed requested follow-up has no completed implementation in `main`.
- **Obsolete:** superseded/rejected approach; it should not be reintroduced as active work without a new decision.

## Repository reconciliation

### Done

- All local feature/documentation branches are ancestors of current `main`; `git branch --no-merged main` returned no local branches.
- All registered project worktrees inspected clean; no uncommitted feature WIP was found.
- The previous reconciliation/documentation branches contain no commits unique versus `main`.
- Core Admin operational surfaces requested earlier are present in `main`: Home Template, Collections, Banner Lists, Promotions/DaroTime, Feature Flags, Category Ranking console, Import/Export, SEO Control Center, Inventory Ledger, Pricing/History, Audit Log, Order Operations, Notifications, Customer 360, Access Control, Global Admin Search and reconciliation/reporting surfaces.

### Not Started / maintenance review

Six remote Dependabot branches are not merged into `main` and require independent compatibility/security review rather than blind merging:

- `anchore/sbom-action 0.24.3`
- `prettier 3.9.9`
- production-security dependency group (10 updates)
- `@types/node 26.6.4`
- `typescript-eslint 8.71.0`
- `vite 8.3.2`

Merged local branches/worktrees can also be pruned as repository housekeeping after no historical worktree is needed.

## Storefront numbered backlog

### Done — 43 items

`SF-BL-001, 002, 003, 005, 006, 009, 010, 011, 012, 013, 014–031, 033–044, 046–048`.

Important scope notes:

- SF-BL-013 is Done because the approved Visual Redesign sequence SF-BL-014 through SF-BL-024 is implemented.
- SF-BL-025 is Done for the approved Review/Rating domain, moderation and public-read scope; applying legacy source data remains SF-BL-008 migration work.
- SF-BL-030 is Done for related/similar recommendations. Frequently-bought-together remains a future source-gated candidate, not fabricated scope.
- Quantity-at-one removal is already implemented: ProductCard uses a Trash action and the shared Cart mutation removes the line at zero.

### Partial — 6 items

| Item      | Implemented boundary                                                                             | Remaining                                                                        |
| --------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| SF-BL-004 | Major Storefront V2 UI/UX/AX slices and automated AX matrix                                      | Continuous reviewed UX/visual follow-ups                                         |
| SF-BL-007 | Versioned category ranking framework, pre-pagination ordering, preview/history/import/activation | Authoritative Product/Business formula, signals and weights                      |
| SF-BL-008 | Provenance-aware review/sales import tooling, target tables and reconciliation                   | Authoritative historical sales export and production migration application       |
| SF-BL-032 | Back-in-stock subscription/readiness, verified customer contact, cooldown and worker flow        | External SMS provider delivery activation                                        |
| SF-BL-045 | Reviews, related products, Brand/content and existing structured data                            | Address-aware PDP ETA and authoritative public Product specification assignments |
| SF-BL-053 | Footer links to the authoritative ENAMAD verification destination                                | Requested official/current visual trust-mark image/embed                         |

### Not Started — 4 confirmed follow-ups

| Item                                                                | Evidence from current main                                                                                                                                         |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SF-BL-049 — Typography / Persian numerals                           | Vazirmatn remains the current self-hosted Storefront font; the requested font/numeral re-evaluation has not been executed                                          |
| SF-BL-050 — ProductCard purchase-control / unavailable visual fixes | compact Add-to-Cart is text-only; hover changes styling but adds no icon; reported icon centering/unavailable responsiveness still need visual correction/evidence |
| SF-BL-051 — Active-filter zero-state                                | chips are hidden at count zero, but the filter summary still renders `0 فعال`                                                                                      |
| SF-BL-052 — Cart request consolidation                              | first-add path still separates hydration/ensure/item mutation; redundant request reduction has not been implemented                                                |

### Blocked remainder inside Partial items

- SF-BL-007: Product/Business ranking formula.
- SF-BL-008: authenticated authoritative historical sales/source export and production data-application evidence.
- SF-BL-032: selected SMS provider/credentials/delivery evidence.
- SF-BL-045: Shipping/location contract for pre-checkout ETA and Catalog attribute-assignment/public-label contract.
- SF-BL-053: approved/current ENAMAD visual/embed source; verification must remain authoritative.

## Recently reported issues reconciled against code

### Confirmed remaining

1. **Typography/numerals:** current token still selects Vazirmatn. This is now SF-BL-049.
2. **Desktop ProductCard Add-to-Cart hover/icon:** current compact CTA has no icon; hover only changes border/background/text. This is now SF-BL-050.
3. **Plus/unavailable responsive visual QA:** responsive CSS exists, but the reported visual defects do not have closure evidence. They remain in SF-BL-050 rather than being falsely marked Done.
4. **Active filters displays zero:** current filter summary explicitly renders the active count at zero. This is now SF-BL-051.
5. **Multiple requests on Add-to-Cart:** current client hydrates Cart state and `addSku` separately ensures Cart before item mutation; analytics may also deliver a request. This is now SF-BL-052.
6. **ENAMAD image:** the authoritative verification link exists, but the Footer uses a generic `BadgeCheck` icon, not the requested official image. This is now SF-BL-053.
7. **Admin local OTP/TOTP usability:** backend already supports `DARO_DEV_DISABLE_STAFF_TOTP=true` only for safe development-localhost use, and Admin already handles the password-only `complete_password_login` response. No repository environment currently sets that override. This is a local configuration/bootstrap follow-up, not a reason to remove production MFA.

### Already resolved

- Decrementing a ProductCard quantity from one uses the remove path and returns the card to Add-to-Cart.
- Shared Cart quantity state and header badge are implemented.
- Cart product images are implemented and raw SKU code is hidden from customer Cart presentation.
- Legacy V1 guest-checkout explanatory copy was removed.
- Footer responsive modernization exists; only the requested ENAMAD visual remains open.

## Production / operational backlog

### Blocked — eight Class-D launch gates

All eight entries in `docs/deployment/launch-blockers.json` remain open and therefore production activation remains blocked:

| ID       | Required evidence / decision                                           |
| -------- | ---------------------------------------------------------------------- |
| Q-COM-01 | production sale/legal eligibility policy                               |
| Q-INV-01 | launch inventory lot/expiry/quarantine/recall policy                   |
| Q-FUL-02 | returns/damage/temperature/delivery-failure policy                     |
| Q-SEO-01 | traffic/backlink/value evidence and redirect retirement approval       |
| Q-SEO-02 | intentional legacy landing/hierarchy/facet migration policy            |
| Q-CON-01 | qualified content ownership and approved health/legal/support evidence |
| Q-INF-01 | SLO/capacity/geography/RPO/RTO/retention/operating budget              |
| Q-INF-02 | controlled real exports, data quality and production migration mapping |

### Blocked / unresolved Class-C decisions

The question register still records seven Class-C decisions. Provider-neutral/domain foundations may exist, but production behavior cannot be invented:

- Q-INV-02 — reservation/backorder/release/shortage policy.
- Q-PRI-01 — tax/accounting/final rounding/provider transfer units.
- Q-PAY-01 — actual PSP/merchant/environment/reconciliation contract.
- Q-PAY-02 — refund/cancellation/failed/duplicate-payment policy.
- Q-FUL-01 — destinations/carriers/rates/cutoffs.
- Q-CUS-01 — final guest/account eligibility and required checkout identity/address.
- Q-CUS-02 — customer continuity/migration matching/proof-channel requirements.

### Partial / environment-gated operations

- Staging/recovery **tooling** is implemented, but execution against the real staging/provider environment remains blocked.
- Deployment/observability foundations exist, but production SLO/alert/retention/provider configuration is not approved by code alone.
- SEO migration tooling/redirect evidence exists, but final production cutover is blocked by Q-SEO-01/Q-SEO-02.
- Automated accessibility coverage exists, but manual assistive-technology, physical-device and cross-engine acceptance remains a separate QA task.
- RUM collection/reporting exists, but production SLO/alert thresholds and retention policy are still operational decisions.

## Obsolete / superseded approaches

These should not be returned to the active backlog without a new explicit decision:

- **Pure opaque infinite scroll** — superseded by SF-BL-026 Hybrid Load More with durable page/canonical/history semantics.
- **Storefront bottom navigation** — explicitly removed; current navigation architecture does not require it.
- **Disabling staff MFA in production** — not an accepted security direction. The supported requirement is a development-localhost password-only bypass where explicitly configured; production continues to require staff MFA.
- Historical phase statements saying Search/Cart/Account or later Storefront capabilities are “gated” are preserved evidence from those phase snapshots and are superseded by later implementation. They must not be interpreted as current backlog.

## Recommended execution order

### Owner-independent implementation now

1. SF-BL-050 — ProductCard CTA/icon/unavailable responsive fixes.
2. SF-BL-051 — Active-filter zero-state UX.
3. SF-BL-052 — Cart Add-to-Cart network-request consolidation.
4. SF-BL-049 — Typography/numeral review and approved font decision.
5. Admin development login bootstrap — enable/document local password-only flow without weakening production MFA.
6. Review the six Dependabot branches sequentially, prioritizing the production-security group.

### Requires external evidence/input

1. SF-BL-053 — approved ENAMAD visual/embed source.
2. SF-BL-007 — Category Ranking formula.
3. SF-BL-008 — authoritative historical sales/export/cutover data.
4. SF-BL-032 — SMS provider.
5. SF-BL-045 — PDP ETA/specification source contracts.
6. Eight Class-D launch blockers and seven Class-C business/provider decisions.

## Reconciliation conclusion

The repository is not missing an unmerged feature branch. The remaining project backlog is now concentrated in three areas:

1. a small owner-independent UX/performance queue (SF-BL-049–052 plus local Admin login bootstrap and dependency review);
2. partial features whose remaining slices need authoritative source/provider/business input;
3. production launch/cutover gates, especially the eight Class-D blockers.

Accordingly, “the old implementation queue is finished” is accurate; “the Daromarket project has no backlog” is not.
