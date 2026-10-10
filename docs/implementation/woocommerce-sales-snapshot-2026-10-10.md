# Verified WooCommerce Review and Sales Staging Import — 2026-10-10

**Status: authenticated-source verification and isolated staging Apply PASS; Production migration remains BLOCKED.**

## Source and safety

- Source: the complete, read-only WooCommerce snapshot of 2026-10-09, bounded by `capturedAt=2026-10-09T19:03:13.807Z` and `completedAt=2026-10-09T19:51:39.612Z`.
- `products.jsonl` was independently verified against the source manifest (SHA-256 `adaf0ceddc09cdf766f159fe6138ad805e46538cf70e7fb97addc4b7a2f4813e`; 1,765 records).
- Every Product has an integer, nonnegative authenticated WooCommerce `total_sales`; 854 are positive, 911 zero. The count is a historical WooCommerce signal, **not** independently reconciled completed-order units or PSP revenue.
- Sales input projected only `id` and `total_sales`, sorted and duplicate-checked. Both exports and raw evidence remain under Git-ignored `.local/migration/woocommerce` and are not committed.
- Approved reviews were loaded offline from manifest-verified `reviews.jsonl`. The importer explicitly projects only public fields; source `reviewer_email` and other private metadata are excluded before snapshot/output/DB application. Any unapproved status is skipped, invalid approved rows fail.
- The import uses immutable cutoff `2026-10-09T19:51:39.612Z` as an **upper bound of the snapshot collection window**, not as proof of an atomic sales instant.

## Reconciliation evidence

| Check | Outcome |
| --- | ---: |
| Authenticated WooCommerce Product rows | 1,765 |
| Current development target with exact `LEGACY-WC-ID` SKU crosswalk | 1,745 |
| Current development target without crosswalk | 20 |
| Isolated Cutover Staging sales rows inserted/upserted | 1,757 |
| Approved Reviews imported into Cutover Staging | 3 |
| Remaining unapproved Variable parent mappings | 8 |
| Staging Orders after import | 0 |

The 12 additional Simple Products exist as disabled drafts **in the isolated Cutover Staging clone** and explain the difference between the 1,745 current development identities and 1,757 staged identities. The eight Variable parents not mapped in staging are source IDs `4918, 4925, 5392, 5553, 9895, 9950, 9952, 19508`; their Variation axes must receive exact approved identities before further sales/operational import. **No title-based joins or fabricated historical sales** were applied.

Before staging mutation, a PostgreSQL custom-format clone backup was retained in Git-ignored `.local/backups/` (66,800,510 bytes). The cloned tables are owned by the local `postgres` role; limited `SELECT,INSERT,UPDATE` grants to the staging import role were temporary. Post-import `INSERT` and `UPDATE` privileges were revoked and confirmed absent. Source/target were guarded to local `127.0.0.1:57542/daromarket_cutover_staging`.

The transaction-based importer writes only first-party `product_review` and `legacy_product_sales_snapshot`. It does **not** create Orders, PSP charges, Stock reservations, shipments, SMS notifications, verified identity or production SEO redirects.

## Repeatable offline entry point

The first-party `scripts/migration/legacy-review-sales.mjs` supports `--reviews-snapshot-manifest <path-to-verified-manifest.json>` instead of relying on the live public Store API. Combine it with existing `--sales-file`, `--sales-cutoff` and explicit `--apply` plus a separately confirmed isolated staging database. Default invocation remains snapshot-only and non-mutating.

Five focused importer tests pass, covering provenance-safe normalisation, sales validation, approved-review filtering, private-field exclusion, tamper detection and duplicate IDs.

## Remaining production gates

- Approve all eight Variable/20 Variation mappings and correctly attribute associated sales.
- Reconcile WooCommerce sales counts against authoritative Order lines where feasible and repeat a fresh source snapshot during controlled legacy freeze; source figures are not a financial ledger.
- Rehearse idempotent import against full-schema Production-like staging, especially all Customers/Orders and active deliveries, with payment, shipping and inventory side effects suppressed.
- Independently approve final SEO preserve/redirect decisions, actual provider states, identity matching and eight Class-D launch gates.
