# SF-BL-042 — Operational Feature Kill Switches

Status: Implemented.

## Decision

Operational kill switches reuse the first-party Feature Flag storage, versioning, RBAC and audit trail, but they are a **reserved global control class** rather than ordinary experiments.

The approved switches are:

- `ops.kill.storefront.recommendations`
- `ops.kill.storefront.search_autocomplete`
- `ops.kill.storefront.cart_quantity_controls`

They are seeded disabled by migration `0042_operational_kill_switches.js`. Enabled means the named nonessential capability is killed.

Payment execution, authentication/authorization, validation, legal/compliance rules, inventory correctness and other safety-critical behavior are deliberately not represented by this registry.

## Safety model

Reserved operational keys cannot be created manually and cannot be edited through the ordinary Feature Flag configuration endpoint. A dedicated version-protected command changes only `enabled` and the operator reason.

`PUT /api/v1/admin/feature-flags/kill-switches/{id}`

requires:

- `feature_flag.manage`;
- the current If-Match version;
- `active` boolean;
- a nonblank operational reason.

Every activation/deactivation increments the Flag version and writes an audit event.

Operational flags use global configuration only: all supported environments and auth states, 100% rollout, no route/surface/subject targeting and no time window. Their evaluations are excluded from `feature_flag_exposure`, so emergency controls cannot contaminate experiment denominators.

## Runtime wiring

### PDP recommendations

When `ops.kill.storefront.recommendations` is active, the Product API skips the related-product query and returns the existing valid Recommendations contract with `basis=none` and an empty item list. Core PDP purchase functionality is unaffected.

### Search autocomplete

When `ops.kill.storefront.search_autocomplete` is active, the suggestion endpoint returns an empty bounded suggestion response. Full Product Search remains available.

### Cart quantity controls

The Storefront shell resolves `ops.kill.storefront.cart_quantity_controls`. When active, inline quantity controls fall back to the existing Add-to-Cart presentation behavior. The kill-switch lookup is fail-soft for the shell; failure to resolve a nonessential switch does not make the entire Storefront unavailable.

## Admin UX

Reserved kill switches appear in Feature Flags but open a dedicated operational editor. The operator sees current state/version and must provide an explicit reason before activating or deactivating the switch. The generic targeting/rollout editor is not available for reserved keys.

## Validation

Repository-pinned Node 24.21.0 / pnpm 12.3.4:

- contract generation/check: PASS;
- API typecheck/lint and 55/55 unit tests: PASS;
- Storefront typecheck/lint and 77/77 tests: PASS;
- Admin typecheck/lint and 9/9 tests: PASS;
- Admin production build: 402.5 KiB entry bundle, under the 450 KiB budget;
- migration 0042 applied to development and test databases;
- dedicated PostgreSQL kill-switch integration: 1/1 PASS;
- integration verifies global activation/deactivation and zero Feature Flag exposure emission;
- repository integrity and Git diff checks: PASS.
