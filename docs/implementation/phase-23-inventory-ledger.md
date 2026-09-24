# Phase 23 — Inventory Ledger

Status: implemented.

- Dedicated read-only ledger workspace at `/inventory/ledger`.
- Latest 1,000 immutable inventory movements joined to Product, SKU, and Stock Location context.
- Network totals for inventory accounts, on-hand, reserved, and available quantities.
- Filters for SKU/product/location/reference and movement reason.
- Existing inventory adjustment API remains the only write path; the ledger does not bypass optimistic concurrency, audit, or append-only movements.
