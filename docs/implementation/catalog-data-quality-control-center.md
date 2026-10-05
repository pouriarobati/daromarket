# Catalog Data Quality & Migration Control Center

Date: 2026-10-05

Status: **Implemented for SF-BL-036**.

## Scope

A read-only operational control center now surfaces catalog and migration inconsistencies from authoritative first-party data. It does not auto-fix, mutate, or infer missing business facts.

### Covered issue classes

- Product without Brand.
- Product without Category assignment.
- Product without primary media.
- Primary media present but not in `ready` state.
- Product without an enabled SKU.
- Enabled SKU without a currently effective selected price.
- Enabled SKU without an Inventory Account on the active stock location.
- Product without an active SEO route.
- Legacy WooCommerce review source-product identity mapped to more than one Daromarket Product.
- Legacy sales source-product identity mapped to more than one Daromarket Product.

## Architecture

- New capability-gated read endpoint: `GET /api/v1/admin/catalog/quality`.
- Authorization reuses `catalog.product.read`; the endpoint exposes no review text, customer data, email, private source payload or mutation action.
- Quality facts are computed server-side before pagination from Catalog, Media, Pricing, Inventory, SEO and migration provenance tables.
- Results are cursor-paginated by Product `updated_at` + `id` and support bounded title/issue filtering.
- Summary counts are global operational facts, while the issue list is drillable to the existing Product editor.
- Migration `0035_catalog_data_quality_indexes.js` adds the missing legacy Review source-product lookup index used by conflict detection.

## Admin UX

The Admin shell now exposes **Catalog Data Quality** under System/Access operations and global Admin search. The page contains:

- aggregate issue counters;
- issue-type filter;
- Product title search;
- paginated affected-product table;
- direct Product-editor link;
- explicit read-only messaging.

No destructive repair button is exposed. Operators must use the owning Product/SEO/Pricing/Inventory workflow so all existing validation, authorization and audit rules remain in force.

## Validation

- Contract generation: PASS.
- API typecheck: PASS.
- Admin typecheck: PASS.
- Targeted ESLint for changed API/Admin files: PASS.
- API unit tests: **33/33 PASS**.
- Admin unit tests: **7/7 PASS**.
- Admin production build: PASS; entry bundle **393.6 KiB** under the 450 KiB budget.
- New PostgreSQL integration test for the quality query: PASS.
- Full integration run: **8/10 PASS**. The new Catalog Data Quality test passes; two unrelated pre-existing/environment-sensitive tests fail (`discovery-facets` test setup lacks runtime INSERT privilege on `price_period`, and `product-slice` MFA verification returned 500).

## Result

SF-BL-036 is complete for the approved read-only operational/data-quality scope. It provides actionable evidence and drill-down without introducing a second source of truth or unsafe automatic corrections.
