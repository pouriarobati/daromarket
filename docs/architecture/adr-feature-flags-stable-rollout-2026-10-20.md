# ADR — Stable Feature Flag Rollouts and Shared Evaluation (2026-10-20)

## Current State / Observed Problems

- Each ProductCard with an item already in the cart independently requested `storefront.cart.quantity_controls` evaluation, producing one public API call per mounted card and redundant exposure attempts.
- Rollout bucket hash included the mutable flag version, so ordinary metadata changes and target updates could silently reshuffle randomly enrolled customers/sessions.
- Admin accepted arbitrary Feature Flag keys without signaling whether any Storefront/Backend consumer existed. Creating a key alone did not turn a feature on.
- Development database had only three operational kill switches; their `enabled` status was false. There was no generic cart quantity flag at the time of inspection.

## Decision

1. Move the quantity-control experiment evaluation to the shared client-side `StorefrontFeaturesProvider`, once per current route rather than once per ProductCard. Respect the server-provided operational kill switch before the experimental result. Absence of a generic experiment means keep baseline stepper behavior.
2. Keep the public evaluate API authoritative for session/customer/anonymous targeting, environment, route, surface, deny lists and timing; do not let callers supply customer IDs.
3. Derive stable percentage rollout from the existing version-1 hash regardless of subsequent flag version increments. Preserve version in exposure events and audit. Existing version-1 members do not change; flags whose assignment was based on versions greater than 1 can be rebalanced **once** during upgrade and should be reviewed before production rollout.
4. Label currently wired/known consumer keys in Admin and explicitly mark unknown keys; declaring an arbitrary flag no longer implicitly claims it has an effect.

## Risks and Follow-ups

- Rollout membership remains stable within a subject kind. Login can change assignment from anonymous to authenticated; this is intentional, since customer targeting has precedence.
- A request failing to evaluate generic flags falls back to baseline behavior. An operational kill switch can still explicitly disable quantity controls.
- The Admin list of known consumers is a conservative, human-maintained catalog. Extend it when new code consumers ship; unknown does not prove none exists in external systems.
- For any live experiment previously using version > 1, compare cohorts before enabling this behavior in Production. Do not use experiment flags to bypass Checkout, Payment, RBAC or security validation.
- Add E2E measurement of exactly one evaluation per client route and exposed cohorts after the next localhost deployment.

## Tests

- Unit tests verify version-stable bucketing for anonymous and authenticated subjects.
- Storefront tests verify exactly one shared flag evaluator owner and retained baseline/kill semantics.
- Admin tests verify the consumer visibility warning.
- API, Admin, Storefront typechecks, tests and production builds form the merge gate.
