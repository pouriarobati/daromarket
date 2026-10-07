# Policy-Gated Retention and Safe Cleanup

Status: **Cleanup foundation implemented; retention durations/legal policy remain owner-gated**

## Scope

SF-BL-062 adds a bounded cleanup mechanism for transient operational and telemetry data without inventing Daromarket retention periods.

Eligible data classes are intentionally narrow:

- Storefront analytics events
- Storefront RUM samples
- Customer OTP challenges
- Staff authentication challenges and unreferenced pre-auth records
- Expired/revoked customer sessions
- Expired/revoked staff sessions
- Stale identity rate-limit windows

The following are **not** part of generic cleanup:

- completed idempotency records;
- Audit Log;
- Order, Payment, Refund or Shipment history;
- Inventory movements;
- Outbox events, unresolved deliveries or consumer receipts;
- Product/Price/Review lifecycle history;
- any historical data subject to a separately approved legal hold.

## Why completed idempotency is protected

An idempotency row can contain the only replay response for an already committed commerce mutation. Deleting that row merely because its current 24-hour response expiry elapsed can make the same client key look new and permit a duplicate committed effect.

The retention preview therefore reports expired completed idempotency rows as
`protectedExpiredCompletedIdempotency`, but no retention cleanup capability can delete them.

Before any such records can be aged out, Daromarket needs a separately reviewed tombstone/replay policy that preserves the uniqueness boundary after response-body retention ends.

## Configuration

Cleanup is disabled when no retention environment is configured.

If any retention setting is present, **all** settings must be present and valid or the Worker fails closed:

- `DARO_RETENTION_ANALYTICS_DAYS`
- `DARO_RETENTION_AUTH_CHALLENGE_DAYS`
- `DARO_RETENTION_SESSION_DAYS`
- `DARO_RETENTION_RATE_LIMIT_DAYS`
- `DARO_RETENTION_BATCH_SIZE` (1..1000)
- `DARO_RETENTION_SWEEP_INTERVAL_MINUTES` (5..1440)

No default retention durations are embedded in code.

## Dry run and execution

`pnpm retention:preview`

prints cutoffs, eligible counts for every cleanup kind and the protected completed-idempotency count. It performs no deletion.

`pnpm retention:cleanup`

additionally requires `DARO_RETENTION_EXECUTE=true`. Without that explicit destructive opt-in it refuses execution.

The Worker automatically schedules bounded cleanup only when the complete retention policy is configured. One sweep deletes at most one configured batch per data class; overlapping sweeps are suppressed.

## Database privilege boundary

Migration `0051_retention_cleanup_boundary.js` creates a fixed `SECURITY DEFINER` function. The runtime receives EXECUTE only; it does not receive broad DELETE permission over the protected tables.

The function:

- accepts only an allowlisted cleanup kind;
- rejects future/null cutoffs;
- limits a batch to 1..1000 rows;
- uses ordered `FOR UPDATE SKIP LOCKED` batches;
- hard-codes each eligible table and eligibility predicate;
- preserves active sessions;
- deletes staff pre-auth only after dependent challenges are gone.

Each executed batch writes an append-only `retention_cleanup_run` record containing kind, cutoff, batch size, deleted count and execution time. Runtime cannot update/delete/truncate those run records.

## Validation

- API lint/typecheck pass.
- API unit suite passes **68/68**, including disabled/partial-config fail-closed behavior, bounded policy parsing and independent cutoffs.
- PostgreSQL integration suite passes **25/25** with the retention migration temporarily installed in the isolated test database.
- The retention integration proves:
  - old analytics/rate-limit rows are deleted;
  - deletion remains batch bounded;
  - expired staff sessions are eligible;
  - an active staff session is preserved;
  - expired completed idempotency remains present;
  - cleanup run records are written.
- Clean migration, partial-to-latest, repeat no-op, runtime boot and privilege validation pass.
- The dry-run CLI was exercised against the local development database with a deliberately non-production 3650-day test policy and performed zero deletion. It reported existing expired completed idempotency only as protected local evidence; this is not a production retention recommendation or metric.

## Remaining production gate

Q-INF-01 still has to approve:

- actual durations for each class;
- legal/privacy hold rules;
- production cleanup cadence/batch size;
- monitoring/alert ownership;
- the idempotency tombstone/replay design;
- historical deletion authorization.

Until those inputs are supplied, production must leave the retention variables unset and cleanup remains disabled.
