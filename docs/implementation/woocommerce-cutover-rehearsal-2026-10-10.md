# WooCommerce staging cutover rehearsal — 2026-10-10

Status: **source-ledger ingestion, financial/identity projection and Catalog ID reconciliation PASS in independent PostgreSQL staging; operational importer and Production Cutover remain explicitly blocked**.

## Scope and verified source

- Source: authenticated GET-only complete WooCommerce snapshot, captured 2026-10-09T19:03:13.807Z and hashed through `manifest.json`.
- Isolated target DB: `daromarket_migration_staging`; credentials only in ignored `.local/migration/woocommerce-staging.env`.
- Snapshot identity: `93909b7e349d94a61ffb6355db5a42093ee073497eef8b805f8c06ef220c2c30`.
- All source Order currency codes are `IRT` (Tomans). Integer IRR conversion uses exact multiplication by 10; invalid/fractional-IRR source monetary amounts fail closed.
- Source-database `commerce_order`, `commerce_order_line`, `customer_profile`, `payment`, `inventory` and `shipment` tables are not written by the rehearsal.

## Rehearsal results

| Evidence                                                                       |  Result |
| ------------------------------------------------------------------------------ | ------: |
| Categories staged                                                              |     508 |
| Products staged                                                                |   1,765 |
| Source Variations staged and projected                                         |      20 |
| Customer source records and identity-safe projections                          | 240,469 |
| Order source records and financial-safe projections                            |   9,253 |
| Immutable Order line snapshots projected                                       |  10,301 |
| Reviews staged                                                                 |       3 |
| Guest Orders preserved as guests                                               |   7,966 |
| Orders with custom statuses requiring mapping approval                         |     507 |
| Orders flagged for payment investigation (statuses may overlap)                |     326 |
| Orders flagged for shipping/fulfillment review (not proof of current activity) |     427 |
| Orders approved for runtime apply                                              |   **0** |

Customer projections explicitly prevent fabricating verified mobile claims. The earlier aggregate source evidence found 10 duplicate normalized-mobile groups; they remain separate WooCommerce identities. Registration/guest associations must use stable source IDs, not fuzzy name/email matching. No passwords are imported.

## Catalog ID crosswalk

| Crosswalk state                                                     |       Count |
| ------------------------------------------------------------------- | ----------: |
| Proven simple SKU identity (`LEGACY-WC-ID`) in current local target |       1,745 |
| Newly observed simple Products requiring creation                   |          12 |
| Unique variable Product target candidates requiring approval        |           8 |
| Variation SKUs requiring identity and option-axis mapping           |          20 |
| Stale target SKU from source Product deleted in WooCommerce         | 1 (`20558`) |

Only existing strict ID-based SKU crosswalks are marked approved in the **staging proposal**. Variable Product candidate IDs are recorded without approval, never title-matched into the production domain. Source 20558 must not be collapsed into new source 23426 merely because a title matches.

## Operational blocking conditions

1. Import/crosswalk all 12 simple Products, approve the 8 variable Product candidates against durable route/provenance evidence, create 20 Variation SKUs and option axes; preserve old Product 20558 historical identity.
2. Finish a fully audited, persistent production-domain legacy provenance and idempotent importer for historical and in-flight Orders/Customers. The current staging projection is **not** this importer and intentionally cannot enable runtime writes.
3. Review the 10 duplicate-mobile groups without automatically claiming ownership or creating verified mobile identities. Customer authentication remains OTP-authoritative.
4. Obtain operator-approved exact custom status and refund/return mappings. Source status labels alone do not establish payment, fulfillment, shipping handover or refund settlement.
5. Reconcile PSP ledger/refunds and carrier tracking; especially `failed`/`cancelled` Orders with paid timestamps and `pws-returned` / `pws-deleted`.
6. Reconcile Product price, inventory snapshot, SKU attribution, order-line total, shipping/tax and currency. Never reserve or deduct stock, generate payment, register shipments or send notifications on imported legacy Orders.
7. Test actual operational domain apply on an **independent full-schema staging clone**, then repeat, and prove no duplicate Orders, side effects or inventory movement.

## Go-live: mandatory second pass (NOT a repeat of existing historical Orders)

1. Before freeze, run a fresh authenticated full six-resource snapshot. Verify every manifest count/hash and create an aggregate delta from the saved baseline.
2. Review all new, changed and missing source IDs, especially new Orders, custom status transitions, returns/refunds, current prices, stock changes, active shipments and new WooCommerce products.
3. Freeze writes on legacy WooCommerce for a controlled window. Capture the final source after freeze, verify the manifest and repeat delta against the latest reconciled baseline. **Do not cut over based on the October 9 baseline alone.**
4. Apply only reconciled source deltas using stable legacy IDs and idempotent keys to the new domain importer; never duplicate historical Orders already applied.
5. Reconcile PSP payment/chargeback/refund state and carrier handovers for every active Order; verify final inventory equals the final WooCommerce authoritative balance, not the sum of historical Order effects.
6. Gate go-live on zero unknown active statuses, zero duplicate source Orders, matching financial totals, matching SKU/stock, tested rollback/roll-forward, stable SEO redirects and production monitoring.
7. Switch commerce authority to the new Admin. Keep legacy WordPress read-only as a support archive for an agreed verification period, and revoke the temporary WooCommerce API key after needed final queries.

### Commands

Rehearsal: `pnpm migration:woocommerce-rehearsal --snapshot <complete-snapshot> --env-file <ignored-staging-env> --confirm-db daromarket_migration_staging --apply`.

Catalog proposal: `pnpm migration:woocommerce-crosswalk --snapshot <complete-snapshot> --env-file <ignored-staging-env> --target-env-file <ignored-target-env> --report <source-to-target-dry-run-report> --confirm-db daromarket_migration_staging`.

Cutover delta (once a newer _complete_ snapshot exists): `pnpm migration:woocommerce-cutover-delta --baseline <old-complete-snapshot> --final <new-complete-snapshot> --report <ignored-aggregate-output>`.

These commands never perform the Production Cutover. The delta report intentionally says `productionApplyAuthorized=false` until a separate approved operational importer and merchant sign-off exist.

**Security:** raw snapshot and staging DB contain personal/financial data. Restrict credentials and backup, enforce deletion/retention policy, and never commit payloads or secrets. A local DB name guard does not replace network and credential isolation.
