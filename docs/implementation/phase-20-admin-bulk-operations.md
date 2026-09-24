# Phase 20 — Admin Product Bulk Operations

Status: implemented.

## Scope

- Bulk selection is available on the Admin product list, up to 100 visible products.
- Supported actions: publish, unpublish, set brand, and replace categories.
- Price and inventory mutations are intentionally excluded; those domains require their own financial and inventory policies.
- Every selected product carries its current owner version for optimistic concurrency.
- The API executes one bounded request in a single transaction. Any stale version or validation failure rolls back the entire batch.
- Action-specific capabilities are rechecked server-side.
- Existing product publish readiness, lifecycle, search projection, outbox events, and audit behavior are reused rather than bypassed.

## Contract

`POST /api/v1/admin/products/bulk`

The request accepts 1–100 unique product/version pairs, an action, an operator reason, and only the payload relevant to that action.

## Validation

- Contract generation/check: pass.
- API and Admin typecheck: pass.
- Admin production build: pass.
- Integration suite: 8/8 pass.
- Integration coverage includes stale-version atomic rollback.
