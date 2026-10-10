# WooCommerce legacy archive migration and operational takeover gates

**Status (2026-10-10): PASS on isolated PostgreSQL staging archive; NOT YET Production Cutover / active commerce order import.**

## Purpose

Capture all historical WooCommerce Customers, Orders and line snapshots as **versioned, source-authoritative records**. Keep evidence for open shipments and user support without calling Checkout, PSP, Inventory, SMS, or carrier integrations. Until operational status, payment and shipping have been independently reconciled, the archive must not assert operational ownership or user authentication.

## Model and migration

- `apps/api/migrations/0066_legacy_woocommerce_archive.js`: forward-only `legacy_woo` schema, no runtime grants, restrictive `PUBLIC` schema access.
- `legacy_woo.snapshot`: source ID, captured/completed timestamps, manifest resource counts, transactional completion.
- `legacy_woo.customer_revision`: `(snapshot_key,source_customer_id)` identity; source email, first/last name, historical addresses. `auth_link_allowed` and `verified_mobile_claim` are **CHECK false**; no `identity_principal`, `customer_profile`, `customer_mobile_identity`, passwords or OTP.
- `legacy_woo.order_revision`: `(snapshot_key,source_order_id)` identity; **raw source status**, original Woo customer ID (0 => guest), PII-bearing historical addresses, source payment reference, shipping lines, source date strings, money in **IRR**, and refund references. `payment_reconciled`, `fulfillment_reconciled`, `operational_apply_allowed` are **CHECK false**.
- `legacy_woo.order_line_revision`: source order-line ID, source product/Variation reference, item title/SKU, quantity, unit/subtotal/total/taxes in IRR with stable `position`; no FK to active Products so an old deleted Product is still historically attributable.
- Woo `IRT` => system `IRR` exactly **×10**, with a source preflight for nonnegative integer IRR (reject any sub-Rial amount); `total_irr` is the original Woo source total converted, not a recomputed PSP settlement.
- Each new verified six-resource snapshot creates a new revision set; never overwrite an old revision. Same-snapshot replay is idempotent and independently reconciles row counts/hashes and line contents.

## Actual staging evidence

- Source complete snapshot: `2026-10-09T19-03-13Z`; SHA-bound key `93909b7e349d94a61ffb6355db5a42093ee073497eef8b805f8c06ef220c2c30`.
- Staging DB: `daromarket_migration_staging`; `.local/migration/woocommerce-staging.env` contains local-only credentials and MUST NOT be committed.
- 240,469 archived customer revisions; 9,253 archived Order revisions; 10,301 archived line revisions; 7,966 guest Orders.
- Sum of Woo source order totals: `158819159000` **IRR**. This is gross source order-record value, _not_ settled revenue or confirmed paid value.
- Staging apply and exact-snapshot replay succeeded. Independent read-only target evidence afterward: 1,754 Products, 1,746 SKUs, 1 Customer, 0 operational Orders, 0 operational Order lines.
- No state-machine payments, shipment registration, stock movement, customer OTP claims, SMS, notifications, or outbox mutations are caused by the archive script.

## Runbook

1. Verify complete source evidence: `pnpm migration:woocommerce-verify --snapshot <complete-source-snapshot>`.
2. Load source ledger to restricted staging: `pnpm migration:woocommerce-stage --snapshot <complete-source-snapshot> --env-file <ignored-staging-env> --confirm-db daromarket_migration_staging --apply`.
3. Run read-only financial and customer quality rehearsal and Catalog strict-ID crosswalk from `woocommerce-cutover-rehearsal-2026-10-10.md`.
4. Archive from the verified ledger: `pnpm migration:woocommerce-archive --snapshot <complete-source-snapshot> --env-file <ignored-staging-env> --confirm-db daromarket_migration_staging --apply`.
5. Repeat (4): counts and hashes must match, no duplicate keys, guest/identity status unchanged.
6. Before go-live, take fresh verified Snapshot then final post-freeze Snapshot, compute `pnpm migration:woocommerce-cutover-delta --baseline <old> --final <new>`; stage and archive **the final complete Snapshot** idempotently.

**Do not** use a full snapshot import while old WooCommerce continues accepting edits and treat it as final live authority; you must freeze/capture/reconcile the last delta.

## Critical remaining gates for actual live takeover

| Gate                      | Current state                                                                                                       | Required evidence                                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Product crosswalk         | 1,745 proven simple SKUs, 12 missing simples, 8 variable candidate parents, 20 unmapped Variations, 1 stale `20558` | Complete and manually approve stable Product/Variant crosswalk, preserve tombstones                                                  |
| Customer account binding  | 240,469 source identities preserved; 10 duplicate normalized mobile groups known                                    | OTP-authenticated ownership linking with guest/no-verified-phone protection                                                          |
| Legacy status mapping     | 507 custom status Orders                                                                                            | Business-approved mapping for all custom states, including active, returned, deleted                                                 |
| PSP/refund reconciliation | 326 Orders flagged for financial review in staging rehearsal                                                        | Source PSP ledger/reference matching, refunds/chargebacks, paid-timestamp contradictions                                             |
| Shipping handover         | 427 Orders flagged for shipping/fulfillment review (**not** all currently in transit)                               | Carrier labels, tracking, customer support and current shipping authority by Order                                                   |
| Commerce runtime import   | **Blocked**                                                                                                         | Separate reviewed, idempotent operational domain importer in full-schema staging with no payment/re-shipment/stock events; E2E twice |
| Production Cutover        | **Blocked**                                                                                                         | Freeze, final snapshot/delta, reconciliation, backup+rollback/roll-forward and explicit operator approval                            |

## Security and retention

Treat archive Customer addresses, emails, phones and transaction references as restricted personal data. The schema intentionally grants no new runtime access; implement explicit read-only Admin RBAC queries for support later. Encrypt backups, restrict database credentials and backups, set a documented retention/deletion policy and redact logs. Never commit source JSONL, env URLs, transaction refs, customer lists or database dumps. Migration `down()` intentionally refuses destructive drops of archival records.

## Trade-offs

This **does not turn old Orders into `commerce_order`**. This is deliberate: asserting Payment status from `date_paid` or shipping status from `pws-*` would be unsafe. An actual operational importer must be approved separately after reconciling money, stock and carrier state. Full per-Snapshot revisions use more storage (240k+ Customer rows per capture), but guarantee forensic reproducibility over the short migration window. Later archiving/deduplication is a separate retention ADR.
