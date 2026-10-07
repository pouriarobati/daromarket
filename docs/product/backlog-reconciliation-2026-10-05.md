# Daromarket Backlog Reconciliation — 2026-10-05

This document is the current reconciliation layer over the repository, Product backlog, implementation evidence, launch-blocker registry, recent reported issues and branch/worktree state. Historical phase notes remain useful evidence but are not treated as current backlog when later implementation has superseded them.

Final committed baseline used for this reconciliation: `main` / `origin/main` at `281cd27` (`feat(storefront): use Daromarket and Enamad brand assets`). During reconciliation, `main` advanced through `4e958f8`, `11a8700`, `51aa79d` and `281cd27`; the status below incorporates all four.

Subsequent review intake (2026-10-05): the user requested recording the architecture/product recommendations after this reconciliation. The [current backlog](storefront-backlog.md#2026-10-05-architecture-and-product-review-follow-ups) now includes 13 open follow-ups, SF-BL-054 through SF-BL-066, rechecked against local `main` at `32c5e5d`. The 53-item counts and zero-remaining-item statements below are preserved as the earlier reconciliation snapshot, not the current queue. There are now 66 numbered entries; no earlier implementation is erased or new fix/production approval claimed by this documentation-only intake.

## Status semantics

- **Done:** implemented in committed `main` for the currently approved scope with repository evidence.
- **Partial:** a meaningful bounded implementation exists, but the approved/requested scope still has a remaining slice.
- **Blocked:** further implementation or activation requires authoritative business/provider/source/environment evidence that the repository must not invent.
- **Not Started:** a confirmed requested follow-up has no completed implementation in committed `main`.
- **Obsolete:** superseded/rejected approach; it should not be reintroduced as active work without a new decision.

## Repository reconciliation

### Done

- Before the reconciliation branch itself, no forgotten local feature-only commit was found outside the then-current `main`; historical local feature/documentation branches inspected were already ancestors of `main`.
- Registered historical project worktrees were clean at the initial scan.
- Previous remaining-work/reconciliation documentation branches had no commits unique versus `main`.
- Core Admin operational surfaces requested earlier are present in `main`: Home Template, Collections, Banner Lists, Promotions/DaroTime, Feature Flags, Category Ranking console, Import/Export, SEO Control Center, Inventory Ledger, Pricing/History, Audit Log, Order Operations, Notifications, Customer 360, Access Control, Global Admin Search and reconciliation/reporting surfaces.
- Local development Admin password-only login is configured by `11a8700` through the existing safe localhost-only TOTP bypass. Production MFA behavior remains unchanged.
- Storefront Persian typography moved to self-hosted Estedad Variable in `51aa79d`.
- Daromarket brand imagery and the official ENAMAD trust-seal image endpoint were integrated in `281cd27`, including CSP and test updates.

### Repository housekeeping

The primary checkout may show a local `.worktrees/` directory because a nested worktree is being used for isolated work. This is workspace infrastructure, not an application backlog item; do not delete it while any associated worktree is active. Once concurrent work is settled, merged historical branches/worktrees can be pruned deliberately.

### Maintenance review

The dependency-maintenance items identified during reconciliation were independently reviewed and reconciled on 2026-10-07; see [Dependency Maintenance Review](../maintenance/dependency-review-2026-10-07.md).

- `anchore/sbom-action 0.24.3`, `prettier 3.9.9`, `typescript-eslint 8.71.1`, `vite 8.3.2` and the current compatible `lucide-react` update are represented on `main` and pass their relevant validation.
- `@types/node` remains deliberately on the Node 24 line to match the pinned Node 24.21.0 runtime/toolchain rather than introducing a Node 26 type surface independently.
- `pg-boss 12.19.1` remains the reviewed queue-runtime version; raw grouped dependency branches are not merged wholesale.

Dependency maintenance therefore no longer represents an unreviewed owner-independent queue; future updates remain individually compatibility-gated.

## Storefront numbered backlog

There are **53** numbered Storefront items after this reconciliation.

### Done — 48 items

`SF-BL-001, 002, 003, 005, 006, 009, 010, 011, 012, 013, 014–031, 033–044, 046–053`.

Important scope notes:

- SF-BL-013 is Done because the approved Visual Redesign sequence SF-BL-014 through SF-BL-024 is implemented.
- SF-BL-025 is Done for the approved Review/Rating domain, moderation and public-read scope; applying legacy source data remains SF-BL-008 migration work.
- SF-BL-030 is Done for related/similar recommendations. Frequently-bought-together remains a future source-gated candidate, not fabricated scope.
- Quantity-at-one removal is implemented: ProductCard uses Trash/remove semantics and the shared Cart mutation removes the line at zero.
- `4e958f8` closes the reported ProductCard control/unavailable visual fixes, active-filter zero state and redundant existing-Cart ensure path.
- `51aa79d` closes the requested Storefront Persian typography change by adopting Estedad Variable.
- `281cd27` closes the requested Daromarket logo and ENAMAD visual trust-mark integration.

### Partial — 5 items

| Item      | Implemented boundary                                                                             | Remaining                                                                        |
| --------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| SF-BL-004 | Major Storefront V2 UI/UX/AX slices and automated AX matrix                                      | Continuous reviewed UX/visual follow-ups                                         |
| SF-BL-007 | Versioned Category Ranking framework, pre-pagination ordering, preview/history/import/activation | Authoritative Product/Business formula, signals and weights                      |
| SF-BL-008 | Provenance-aware review/sales import tooling, target tables and reconciliation                   | Authoritative historical sales export and production migration application       |
| SF-BL-032 | Back-in-stock subscription/readiness, verified customer contact, cooldown and worker flow        | External SMS provider delivery activation                                        |
| SF-BL-045 | Reviews, related products, Brand/content and existing structured data                            | Address-aware PDP ETA and authoritative public Product specification assignments |

### Not Started — 0 numbered owner-independent items

There is no remaining numbered Storefront item whose next approved implementation can be completed correctly without either new reviewed UX input or authoritative external/business/provider data.

### Blocked remainder inside Partial items

- SF-BL-007: Product/Business ranking formula.
- SF-BL-008: authenticated authoritative historical sales/source export and production data-application evidence.
- SF-BL-032: selected SMS provider/credentials/delivery evidence.
- SF-BL-045: Shipping/location contract for pre-checkout ETA and Catalog attribute-assignment/public-label contract.

## Recent reported issues reconciled against current main

### Resolved

1. **ProductCard desktop Add-to-Cart Plus/hover alignment:** `4e958f8` uses centered inline-flex composition and preserves the Plus affordance through hover styling.
2. **Unavailable ProductCard responsiveness:** `4e958f8` constrains availability-overlay text against wrapping regressions. Further subjective polish belongs to the continuous SF-BL-004 review epic, not an unresolved known defect.
3. **Active Filters showing zero:** `4e958f8` renders the active count only when it is greater than zero.
4. **Redundant Add-to-Cart Cart-ensure request:** `4e958f8` passes the hydrated authoritative Cart version into `addSku`, so an existing Cart no longer performs a redundant ensure request before item mutation. A first-ever anonymous Cart still legitimately requires Cart creation plus item mutation; analytics remains a separate semantic request when flushed.
5. **Cart decrement/removal at quantity one:** the shared ProductCard Cart flow uses Trash/remove semantics at quantity one.
6. **Admin local OTP/TOTP usability:** `11a8700` configures `DARO_DEV_DISABLE_STAFF_TOTP=true` for the local API environment. The Admin flow already handles password-only completion; production MFA remains required.
7. **Persian font/numeral direction:** `51aa79d` replaces Vazirmatn with self-hosted Estedad Variable through the existing font-token boundary.
8. **Daromarket logo / ENAMAD image:** `281cd27` integrates the Daromarket logo asset and official ENAMAD image endpoint while retaining the verification destination and updating CSP/tests.
9. **Cart imagery / raw SKU / V1 copy:** product images are shown, raw SKU is hidden from customer Cart presentation, and the V1 guest-checkout explanatory copy is removed.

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
- **Disabling staff MFA in production** — not an accepted security direction. The supported requirement is a development-localhost password-only bypass; production continues to require staff MFA.
- Historical phase statements saying Search/Cart/Account or later Storefront capabilities are “gated” are preserved evidence from those phase snapshots and are superseded by later implementation. They must not be interpreted as current backlog.

## Recommended execution order

### Owner-independent work remaining outside numbered Storefront backlog

Dependency-maintenance review is complete on the current main baseline; the former six-branch review item is closed and must not be reintroduced as active backlog.

1. Prune obsolete merged branches/worktrees only after concurrent work has settled.
2. Run final manual visual/device/assistive-technology/cross-engine acceptance as launch readiness approaches.
3. Continue SF-BL-004 only as bounded, evidence-backed UX/AX slices when a concrete reviewed issue is identified; do not create polish work merely to keep the queue busy.

### Requires external evidence/input

1. SF-BL-007 — Category Ranking formula.
2. SF-BL-008 — authoritative historical sales/export/cutover data.
3. SF-BL-032 — SMS provider.
4. SF-BL-045 — PDP ETA/specification source contracts.
5. Eight Class-D launch blockers and seven Class-C business/provider decisions.

## Reconciliation conclusion

The old owner-independent numbered Storefront implementation queue is closed. That does **not** mean the Daromarket project has no backlog.

Remaining work is concentrated in:

1. repository housekeeping and manual acceptance;
2. partial features whose remaining slices require authoritative source/provider/business input;
3. production launch/cutover gates, especially the eight Class-D blockers and seven Class-C decisions.

The recommended project phase is therefore **Launch Blocker Resolution plus evidence-backed operational closure**, with new feature development only when a concrete approved requirement appears.
