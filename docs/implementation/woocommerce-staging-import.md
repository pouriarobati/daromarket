# WooCommerce staging ingestion

Status: staging ledger tooling added; runtime Customer/Order apply is NOT authorized.

The command `pnpm migration:woocommerce-stage --snapshot PATH` verifies a full six-resource snapshot and reports aggregate counts without touching PostgreSQL.

For isolated staging, use `--apply --env-file LOCAL_IGNORED_FILE --confirm-db daromarket_migration_staging`. The ignored file contains `DARO_WC_STAGING_DB_URL`, which must refer to an independently provisioned staging database, never the runtime database. The database name must include the `staging` or `test` segment and exactly match `--confirm-db`.

The dedicated `woo_legacy_stage` schema stores a source snapshot manifest and immutable-keyed source records. Batches can be replayed after interruption. Payloads include customer/order personal information: restrict access, encrypt at rest and in transit, and define retention before applying.

Operational migration blockers remain: 12 missing simple products; 8 variable parent crosswalk approvals; 20 variation SKUs; 10 duplicate-mobile groups without proof of OTP ownership; mapping nine custom `pws-*` order statuses; and historic money/fulfillment reconciliation. Importing source records into staging does not create commerce orders, trigger payments, deduct inventory, register shipments, or send notifications.

Never map a product by title alone, assert phone verification from WooCommerce billing data, or merge guest Orders into an arbitrary Customer. Product ID 20558 must retain its independent historic identity. A full cutover still needs an operational importer, staging rehearsal, final capture, write freeze, active-order takeover and rollback runbook.

## Execution evidence: 2026-10-10

- An independent local PostgreSQL database named `daromarket_migration_staging` was provisioned with a dedicated login and an ignored local credential file.
- A six-resource synthetic fixture was applied successfully against PostgreSQL before the full import.
- Full source snapshot key: `93909b7e349d94a61ffb6355db5a42093ee073497eef8b805f8c06ef220c2c30`.
- Staging ingestion PASS: 508 categories, 1,765 products, 20 variations, 240,469 customers, 9,253 orders and 3 reviews; load state `complete`.
- Repeat invocation PASS with stable counts; post-stage SQL reconciliation also PASS, including the 14 observed order statuses.
- The existing operational target remains unchanged at 1,754 Products, 1,746 SKUs, 1 Customer profile, 0 Orders and 0 Order lines.
- Aggregate-only local evidence: `.local/migration/woocommerce-staging-reconciliation-2026-10-10.json` (not tracked).
- Remaining gating items are documented in `woocommerce-source-evidence-2026-10-10.md`; operational domain import and cutover are **not** complete.
