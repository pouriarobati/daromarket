# Legacy review and sales migration

Updated: 2026-10-10.

**Subsequent evidence (2026-10-10):** The prior public Store API limitation below is historical. A complete authenticated, SHA-256-verified WooCommerce snapshot contains explicit historical sales values for 1,765 Products. An isolated Cutover Staging clone has received 1,757 sales snapshots and three approved Reviews, with eight Variable parent identities remaining unapproved. Production apply/cutover remains blocked. The importer now supports an offline, checksum-verified authenticated review source. See [current verified evidence](woocommerce-sales-snapshot-2026-10-10.md).

## Scope

This slice establishes the production migration boundary for historical WooCommerce product reviews and sales signals without inferring missing commerce history.

## Review source discovery

The public legacy WooCommerce Store API endpoint at `/wp-json/wc/store/v1/products/reviews` was queried directly on 2026-10-04.

Observed source facts:

- `X-WP-Total: 3`
- all three returned records are public/approved product reviews;
- source fields available include review ID, product ID, public reviewer display name, review HTML, rating, verified flag and creation timestamps;
- private email, IP address and user-agent are not required or persisted;
- the three source product IDs are present in the operator evidence file `.local/db-legacy-ids.txt`, captured from the imported legacy SKU population. The small `.local/legacy-product-crosswalk.json` is not the authority for this importer; runtime mapping is resolved from the target database by the stable `LEGACY-WC-<sourceProductId>` SKU code.

A source snapshot and reconciliation report are written to the operator-only `.local` directory and are not committed.

## Target model

Migration `0032_legacy_review_sales.js` adds:

- `product_review` with stable source provenance and an idempotency uniqueness rule on `(source_kind, source_review_id)`;
- published-review lookup indexing by Product and source timestamp;
- `legacy_product_sales_snapshot` for authoritative historical sales snapshots only.

Legacy Product mapping is performed by the stable imported SKU code `LEGACY-WC-<sourceProductId>`. Title matching is forbidden.

## Importer

Run:

`pnpm migration:legacy-review-sales`

The default mode is snapshot-only and performs no database mutation.

Database application requires explicit `--apply` plus `DARO_MIGRATION_DB_URL`. Review application is restartable/idempotent.

Historical sales require an explicit authenticated export:

`pnpm migration:legacy-review-sales -- --sales-file <file.json> --sales-cutoff <ISO timestamp> --apply`

The sales importer accepts only explicit non-negative `total_sales` values with a declared cutoff. It does not use review counts, popularity ordering, stock, page views or other proxies.

## Validation

- migration helper tests: 3/3 PASS;
- public legacy review discovery: 3 records captured;
- no authoritative public historical-sales total was exposed, therefore zero sales rows were fabricated;
- live DB apply is not claimed: the project migration databases on ports 57542/57543 were offline during this validation, and the unrelated PostgreSQL listener on 5432 rejected the project migrator credential.

## Remaining evidence gate

When the project migration database is available, run migration 0032 and the importer with `--apply`, then retain the generated reconciliation report. Historical sales remain source-gated until an authenticated WooCommerce product/order export is supplied.
