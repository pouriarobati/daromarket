# SF-BL-040 — Experiment Exposure Analytics

Status: Implemented.

## Goal

Make A/B reporting valid by requiring a predeclared experiment contract, an exact Feature Flag assignment version, a durable rollout-exposure denominator and deterministic post-exposure outcome attribution before any uplift value can be shown.

## Experiment contract

Each experiment is bound to exactly one Feature Flag version and declares before activation:

- hypothesis;
- primary outcome: Add to Cart, Checkout Start, Order Created or Paid Order;
- attribution window from 1 to 720 hours.

Lifecycle is explicit: Draft → Active → Closed. Creation requires an enabled Feature Flag with a rollout strictly between 0% and 100%, so both Control and Treatment are possible. Create/Activate/Close operations are capability-gated and protected by If-Match versions.

## Denominator and assignment rules

Only durable `feature_flag_exposure` records with `evaluation_reason='rollout'` and the exact declared Flag version enter the experiment denominator. Explicit customer/session/anonymous targeting is excluded from A/B uplift because it is not a randomized rollout cohort.

The report collapses repeated exposures to one first exposure per Session and Variant. If a Session is observed in both variants, that Session is excluded from both arms and surfaced as a Variant Conflict instead of silently contaminating the denominator.

An Active experiment whose current Feature Flag version no longer matches its declared assignment version becomes non-reportable. A Closed experiment remains a historical report for its frozen version.

## Outcome attribution

Outcomes must occur after first exposure and before the configured attribution-window boundary.

- Add to Cart and Checkout Start use privacy-bounded Storefront analytics events.
- Order Created uses the bounded Checkout `order_created` event.
- Paid Order joins the Order ID from the Checkout event to authoritative `commerce_order.payment_status='paid'`.

The client never self-declares a paid conversion.

## Reporting policy

Control and Treatment each expose:

- distinct exposure sessions;
- attributed outcome sessions;
- conversion rate.

Relative uplift is emitted only when:

1. the contract is Active or historically Closed;
2. the assignment version is valid for an Active experiment;
3. both Control and Treatment have non-zero denominators.

Otherwise `relativeUpliftPct` is null with an explicit reason. No statistical-significance claim, confidence interval or winner declaration is fabricated by this slice.

## Admin UX

Each existing Feature Flag editor now contains an Experiment Contract & Exposure Analytics panel. Authorized operators can create the Draft contract, activate it and close it. The same panel displays denominator health, variant conflicts, conversions and relative uplift only when reportable.

## Persistence

Migration `0041_experiment_exposure_analytics.js` adds `feature_flag_experiment_contract` with:

- immutable Flag-version ownership;
- bounded lifecycle/status/outcome/attribution constraints;
- explicit audit actors;
- one contract per Flag version;
- runtime SELECT/INSERT/UPDATE grants only.

Existing durable exposure rows remain the assignment evidence source.

## Validation

Validated with the repository-pinned Node 24.21.0 / pnpm 12.3.4 toolchain:

- contract generation/check: PASS;
- API typecheck: PASS;
- API unit suite: 51/51 PASS;
- dedicated PostgreSQL integration: PASS for Draft/Activate/Close lifecycle, deterministic rollout exposure denominator, outcome attribution, version-change invalidation and historical Closed reporting;
- Admin typecheck: PASS;
- migration 0041 applied successfully to development and test databases.

This implementation provides experiment measurement correctness, not automatic experiment activation, statistical significance testing or an authorization mechanism.
