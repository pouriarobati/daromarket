# Incremental Module Ownership Baseline

Status: **Implemented baseline; decomposition remains incremental maintenance**

## Scope

SF-BL-066 is intentionally delivered as bounded slices rather than a wholesale rewrite.

This slice extracts Storefront telemetry HTTP coordination from the 2,300+ line commerce registrar and strengthens executable ownership boundaries.

## Changes

- Storefront analytics/RUM write coordination now lives in `http/storefront-telemetry.ts`.
- Analytics persistence and RUM persistence remain owned by their existing domain modules; the HTTP layer performs no SQL.
- Browser measurement-session normalization remains at the transport boundary before Analytics receives the batch.
- API domain modules are now explicitly forbidden from importing HTTP or workflow coordination code.
- Boundary fixtures prove both forbidden reverse dependencies and an allowed foundation dependency.
- Boundary parsing is BOM-safe and test sources are explicitly permitted to consume injected environment configuration.
- Admin Product Presentation icon picker no longer imports runtime data from the transport-contract package; runtime presentation metadata is Admin-owned while the icon-key type remains contract-checked.

## Preserved behavior

No route, OpenAPI contract, RBAC capability, transaction boundary, idempotency behavior or persistence ownership changed.

## Validation

- Executable boundary suite: 5/5 PASS.
- API lint/typecheck and unit tests: 61/61 PASS.
- Admin lint/typecheck and tests: 13/13 PASS.
- Repository integrity and git diff checks PASS.

Further decomposition of `commerce.ts`, Merchandising application and Admin CommerceApp should continue opportunistically with domain changes; this baseline does not authorize a large rewrite.
