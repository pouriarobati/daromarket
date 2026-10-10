# WooCommerce handover queue and catalog staging rehearsal — 2026-10-10

**Result: isolated staging rehearsal PASS; production activation BLOCKED pending factual approval and external-provider evidence.** This is a forward-only staging data tool. It is not the legacy-commerce-order runtime importer.

## Historical Order takeover worklist

- Migration `0067_legacy_woocommerce_handover_queue.js` creates `legacy_woo.handover_queue` and `legacy_woo.handover_revision_history`.
- Every WooCommerce Order is identified by its stable source Order ID and the latest hashed, completed Snapshot. A newer Snapshot may update the review row; a replay or **older** Snapshot cannot overwrite newer evidence.
- `reviewed_state` is permanently CHECK-constrained to `pending`, `operational_owner` to `woocommerce`. Neither an Order Payment nor a Shipment nor Inventory nor customer-OTP identity is changed.
- Raw statuses are preserved, never fabricated. `requires_status_approval` checks custom WooCommerce statuses, `requires_payment_evidence` flags conflicting source paid timestamps/return/deleted cases, and `requires_fulfillment_evidence` flags potentially active delivery/processing cases. These groups can overlap; a review flag does not prove the Order is paid or in transit.
- Latest snapshot worklist and historical statuses are stored separately. No phone, address, customer name, email, or transaction reference is copied into the handover queue.
- Runtime takeover requires an additional separately reviewed operator workflow with verified PSP/courier evidence and all appropriate authorization checks. This version **cannot** silently authorize import into `commerce_order` or call payment/carrier providers.

Actual source: 9,253 Orders, 7,966 guests, 507 custom-status Orders, 326 financial-review Orders, 427 fulfillment-review Orders, 0 unauthorized takeovers. Repeated execution returned the same counts. Source Archive contains 240,469 historical Customers and 10,301 Order lines, with IRR-native historical amounts converted from Woo `IRT` ×10.

## Catalog clone rehearsal

- Source: independently SHA-256-verified, complete October 9 WooCommerce snapshot and an existing source-to-target dry-run crosswalk.
- Non-production independent database `daromarket_cutover_staging` was cloned from local `daromarket` using PostgreSQL `pg_dump` and restore. The source baseline was **read only**; clone had 1,754 Products, 1,746 SKUs, zero Orders.
- `woocommerce-missing-simple-rehearsal.mjs` requires explicit `--apply`, `--confirm-db daromarket_cutover_staging`, a development-baseline database URL on localhost, a source snapshot and a matching dry-run report. It aborts for an active existing SKU or changed Source ID. Price and Inventory are **not invented**.
- All 12 missing simple Product IDs were created as **draft** Products with **disabled** `LEGACY-WC-ID` SKUs, without routes/media/categories/prices/availability. Clone now contains 1,766 Products, 1,758 SKUs, zero Orders; all 1,746 original SKUs remain untouched. Replay created zero more records.
- The eight variable parents remain pending operator approval despite a unique title candidate. An explicit route/slug inspection found **3 matching route leaves** (source IDs `4918`, `4925`, `19508`) and **5 differing route leaves** (`5392`, `5553`, `9895`, `9950`, `9952`); even matches are not an owner-approved identity crosswalk. Their 20 Variations have nonempty axes: taste, pack count or weight; axis and option semantics need exact approved mapping. No live SKU was generated for them.
- Original target has one stale legacy SKU ID `20558`; it must remain historically traceable and must not be merged into a differently identified source Product merely because titles match.

## Commands

Order staging (after source Ledger and Archive):

```sh
pnpm migration:woocommerce-handover --snapshot <verified-complete-snapshot> --env-file <ignored-local-staging-env> --confirm-db daromarket_migration_staging --apply
pnpm migration:woocommerce-cutover-readiness --snapshot <verified-complete-snapshot> --env-file <ignored-local-staging-env> --confirm-db daromarket_migration_staging
```

**Expected:** `productionCutoverReady: false` with explicit blockers. `--assert-ready` exits with status 2 when gated.

Catalog drafting **only in a separately cloned local test database**, never in the active target:

```sh
pnpm migration:woocommerce-catalog-drafts --snapshot <verified-complete-snapshot> --report <ignored-crosswalk-report> --env-file <ignored-local-migration-env> --confirm-db daromarket_cutover_staging --apply
```

## Must-Have before Production Cutover

1. Finish the 8 parent mappings and 20 Variation options with Product Category/Media/SEO and appropriate pricing/stock from final authoritative source; enable only after publish rules.
2. Approve custom statuses and reconcile PSP captures/refunds/chargebacks for **all** financial exceptions, not only Woo paid timestamps.
3. Verify each active shipment's tracking ID, carrier and handover owner, with no repeated booking, SMS or stock movement.
4. Complete a reviewed, idempotent runtime importer into full-schema staging for appropriate historical Orders and proven customer identity; E2E replay and financial/inventory invariants, including refunded/failed/cancelled and guest cases. The history-only archive is not sufficient for this.
5. Obtain provider-specific staging credentials and evidence, launch infrastructure, real backup/restore, monitoring, load/performance and validated SEO preserve/redirect map. Obtain qualified owner sign-offs on remaining Class-D production gates.
6. Repeat an authenticated, complete six-resource source Snapshot after controlled legacy freeze, reconcile final Delta and correct source facts. Do not reuse October 9 Order/Inventory/Shipping statuses as final truth.

## Data isolation and risk

Raw Customer and Order data remain in ignored `.local/` and restricted local staging databases. Never store provider secrets, personal contact details or the raw snapshot in Git. Clone access is restricted to local development. Neither the new queue nor draft-catalog tool provides a mechanism to charge/refund a customer or send SMS or create a shipment.

**Risk:** the machine readiness preflight is intentionally fail-closed: third-party payment/courier/PSP verification, operator signature and authoritative final freeze cannot be inferred from database statuses. A later evidence-verification feature must make these gates actionable; forcibly passing the flag or fabricating approval is forbidden.
