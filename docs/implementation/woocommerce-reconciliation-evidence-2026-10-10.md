# WooCommerce review evidence and full-schema staging clone (2026-10-10)

**Status: staging-only evidence collected; external provider reconciliation and operational takeover NOT approved.**

## Deliverables

- The script `scripts/migration/woocommerce-reconciliation-evidence.mjs` extracts **minimal operator review packets** from a complete, SHA-256-verified six-resource WooCommerce Snapshot, its immutable legacy archive, source order handover queue and ID-based Catalog crosswalk.
- The command is `pnpm migration:woocommerce-reconciliation-evidence --snapshot <SNAPSHOT> --env-file <IGNORED-STAGING-ENV> --confirm-db daromarket_migration_staging --output-dir .local/migration/<UNIQUE-DIRECTORY>`.
- Output files: `overview.json`, `psp-reconciliation.json`, `carrier-reconciliation.json`, `custom-order-statuses.json`, `catalog-crosswalk-review.json`.
- Exclusive file creation forbids overwriting operator review files, even on script replay. Export must be under the repository's ignored `.local/` directory.
- Financial packets have Woo Order ID, source row SHA-256, source paid timestamp, source status and original IRR total; settlement proof, captured/refunded money and reviewer approval fields remain **null**.
- Carrier packets contain Woo Order ID and status; tracking, carrier evidence, current fulfillment owner and approval remain **null**.
- The custom status review list preserves original source statuses and contains empty authenticated-label/target-state approval fields.
- The Catalog review captures twelve unapproved simple Product IDs, eight proposed variable parent IDs, and the exact axis and option pairs for twenty source Variations; title matches never prove identity.
- No customer email, phone, address or name is copied to these evidence packets. Product permalinks are normalized to the HTTPS source's pathname without any URL query string. Never commit source Orders, Customer records, PSP references or provider API secrets.

## Verified aggregate counts

| Review area                     | Flagged |
| ------------------------------- | ------: |
| Financial exceptions            |     326 |
| Potential fulfillment handovers |     427 |
| Custom Woo statuses             |     507 |
| Missing simple Products         |      12 |
| Variable parent proposals       |       8 |
| Unapproved Variations           |      20 |

These sets overlap. **326 financial exceptions do not constitute the entire PSP ledger.** Reconcile all captures, settlements, returns and refunds independently. **427 fulfillment reviews do not establish that 427 packages remain in transit.** Source Order status, date_paid and carrier-like slugs alone are not proof.

## Staging rehearsal

- Original development database `daromarket`: 1,754 Products, 1,746 SKUs, 0 Orders, preserved and read-only.
- Full-schema cloned database `daromarket_cutover_staging`: 1,766 Products, 1,758 SKUs including 12 newly created **disabled Draft** Product/SKU pairs, 0 runtime Orders before archive application.
- An independent connection to the cloned database was generated from the ignored local development DB URL. Only the clone received PostgreSQL CREATE privileges for the migrator; never grant additional privileges to the operational database.
- The verified six-resource source ledger was loaded to the clone: 508 categories, 1,765 Products, 20 Variations, 240,469 Customers, 9,253 Orders and 3 Reviews. Source still has no authority to initiate payments, inventory or shipments.
- Next steps in the full-schema clone: populate the isolated `legacy_woo` archive and handover worklist, run ID-only crosswalk and rerun assertions to prove runtime commerce order count is unchanged.

## Operational approvals still required

1. PSP reconciliation from independent provider statements and refund/chargeback records, including contradictions and recent captures.
2. Real carrier identity/tracking/current status and merchant/operator assignment for orders still needing fulfillment.
3. An authoritative merchant-approved mapping for all nine legacy `pws-*` statuses; no inferred target state.
4. Verified Product identity, price/inventory/publication parity, eight variable parent mappings, twenty Variant option signatures and the historical `20558` tombstone.
5. Real source freeze, freshly captured complete final Snapshot and source-to-target Delta, backup and tested roll-forward/recovery.
6. Separate E2E-proven and audited operational historical Order importer; customer accounts must only bind through authenticated ownership and no automatic guest-to-customer merge.
7. Production provider credentials, security/observability evidence and eight open Class-D Launch gates. CI passing does **not** approve these business/infrastructure prerequisites.

These evidence packets remain **review queues**, not a waiver or an authorization to apply old Orders to `commerce_order`, charge the PSP, book shipment, reserve stock or send SMS.
