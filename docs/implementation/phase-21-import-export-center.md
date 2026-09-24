# Phase 21 — Import / Export Center

Status: implemented.

## Scope

- Dedicated Admin workspace at `/operations/import-export`.
- Product CSV export for up to 5,000 products, including stable identifiers, versions, classification, and lifecycle status.
- Product draft CSV import for up to 500 rows per request.
- Required import header: `title,shortDescription,brandId,categoryIds,primaryCategoryId`.
- Import Preview validates CSV structure, field bounds, UUIDs, active brand references, category references, duplicate category IDs, and primary-category membership.
- Final import re-runs validation and creates the full batch in one database transaction.
- Failed validation or any row failure rolls back the complete import.
- Import operations are audited with the operator reason.
- Import intentionally creates Draft catalog products; pricing, SKU, inventory, publication, and SEO remain explicit domain workflows.

## Validation

- Generated OpenAPI/client contracts.
- API/Admin type-safe integration.
- Integration coverage includes Preview, Import, and Export.
