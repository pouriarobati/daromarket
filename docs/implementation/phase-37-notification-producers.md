# Phase 37 — Operational Notification Producers

Status: implemented.

## Scope

- Durable, idempotent notification production through unique dedupe keys.
- Payment failure alerts targeted to staff with order visibility.
- Refund failure alerts targeted to order operators.
- Inventory reservation expiry warnings linked to the affected order.
- Scheduled homepage publication failure alerts for stale schedules, revoked permission and publication readiness failures.
- Worker sweep failures produce best-effort hourly-deduplicated alerts without allowing notification persistence failures to cascade into worker crashes.

## Deliberate exclusions

- Low-stock alerts are deferred until a configurable threshold policy exists.
- Order-stuck alerts are deferred until SLA thresholds are defined.
- Import failures remain synchronous today; a notification inserted in the failed import transaction would roll back. Terminal import alerts belong with the future durable Job Center/background import execution.
- Pricing schedules are effective-dated records and currently have no failing background activation process to alert on.

## Validation

- API typecheck/build: pass.
- Integration suite: 9/9 pass.
- Migration validator: clean install, partial-to-latest, repeat no-op and runtime boot pass.
- Payment failure + retry and refund failure + recovery are covered.
- Provider-event replay does not duplicate alerts.
