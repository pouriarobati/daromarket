# Catalog Data Quality Query Performance

Status: **Implemented**

## Problem

The Admin Catalog Data Quality page exceeded the runtime statement timeout on the local representative dataset (about 1.8k products / 1.5k SKUs). The original projection evaluated multiple overlapping correlated `EXISTS / NOT EXISTS` checks per Product and recomputed the same expensive relationships for both page rows and summary statistics.

This was a query-shape defect; increasing `statement_timeout` would have hidden it rather than fixing it.

## Change

The quality projection is now set-based:

- Product/category existence is precomputed once.
- Current-price SKU membership is precomputed from Price Timeline / active Price Periods.
- Active-inventory SKU membership is precomputed from Inventory Accounts / active Stock Locations.
- SKU readiness is aggregated once per Product.
- Primary media, SEO route and legacy identity conflicts are joined from bounded relation sets.
- Existing quality-score and issue semantics remain unchanged.

No new timeout override or cache was introduced.

## Validation

- Baseline isolated integration test: approximately 3.2 seconds process time and statement-timeout failure.
- After rewrite: approximately 0.55 seconds total isolated process time.
- Full integration suite: Catalog Data Quality test approximately 102 ms.
- API lint/typecheck and 61/61 unit tests pass.
- Full PostgreSQL integration suite passes 22/22.
- Clean/upgrade/no-op migration and runtime privilege validation pass.

The optimization preserves the existing `product-readiness-v1` score definition and public/Admin API contract.
