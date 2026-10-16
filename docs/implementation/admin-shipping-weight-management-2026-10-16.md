# Admin SKU shipping-weight management (2026-10-16)

## Ownership and flow

Shipping weights belong to **SKU**, not Product or Category. `sku.weight_g` is a per-sellable-unit packed weight in grams, distinct from net content and provider packaging tare. Shipping cost continues to use checkout quote-line snapshots: weight × quantity, subject to provider packaging settings. Previously created quotes need regeneration after a SKU weight edit.

### Single SKU

Admin > Products > Product detail > SKU > Verified shipping weight.

Staff with `catalog.sku.manage` must provide measured packed grams, evidence source and a reason. `PUT /api/v1/admin/skus/{id}/shipping-weight` uses the standard staff session, CSRF, Idempotency-Key and If-Match SKU version. The write updates `sku.weight_g` and its version, inserts immutable `shipping_weight_verification` (including the previous weight) and records an `audit_log` entry in one transaction. Historic evidence is available with `GET .../{id}/shipping-weight/history` to authorized readers.

Changing a weight has *no retroactive effect* on existing order/checkout snapshots.

### Bulk CSV

Admin > Products > Verified shipping weight bulk import. Download a template from `GET /api/v1/admin/skus/shipping-weight/missing?cursor=...`; the response is paginated by SKU ID (500 records per page). The downloaded CSV matches the existing CLI importer: `sku_id,sku_code,product_title,verified_weight_g,evidence_source`.

Review each SKU match and complete only actual measured or documented gross packed weights. Browser CSV import accepts up to 2500 populated rows/1MiB, validates the format and duplicate IDs, and requires a **preview** and affirmative verification checkbox before applying. `POST /api/v1/admin/skus/shipping-weight/import` supports `dryRun`; applying operates in a single DB transaction, records each SKU's evidence/audit, and never overwrites already-weighted SKUs. Unknown/archived SKUs or invalid evidence fail and roll back the entire batch.

For larger files and offline warehouse workflows, the existing `apps/api/scripts/import-verified-shipping-weights.mjs` remains available and exports the same verification evidence format.

### Safety and launch validation

- No estimation based on product name, volume or category.
- Missing positive weight still makes provider shipping quotes unavailable; do not assign a default weight.
- Recheck checkout after updates so the shipping quote snapshots are fresh.
- Post/Tipax provider registration, merchant credentials and actual test shipments remain independently gated.
- The field is a catalog data-quality issue; **not** a reason to silently alter a user's cart.
