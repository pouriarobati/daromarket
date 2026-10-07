# Worker Progress and Backlog Monitoring

Status: **Monitoring foundation implemented; operational alert routing/drill remains environment-gated**

## Scope

SF-BL-065 adds worker-progress signals that do not depend on completed jobs, so legitimate idle periods can be distinguished from a stalled relay/consumer or failed scheduled sweep.

## Signals

The worker now emits bounded low-cardinality telemetry for:

- `outbox.relay.heartbeat` — every successful or failed relay scan, including no-work scans.
- `outbox.consumer.heartbeat` — consumer progress when a delivery is processed.
- `outbox.outstanding.oldest_age` — age in seconds of the oldest pending/leased/enqueued delivery.
- `outbox.delivery.pending_count` — current pending delivery count.
- `outbox.delivery.dead_letter_count` — current dead-letter count.
- `worker.sweep.heartbeat` — success/failure heartbeat for scheduled homepage publication, reservation-expiry and back-in-stock sweeps, even when zero records are due.

The existing per-delivery attempts and age metrics remain unchanged.

## Semantics

- A relay heartbeat with zero claimed deliveries means the relay is alive and idle, not stalled.
- Oldest outstanding age only considers unfinished states; completed/dead-letter/resolved deliveries do not inflate it.
- Dead-letter count is reported independently of relay progress.
- Scheduled sweep heartbeats are emitted on every completed invocation, not only when work was found.
- Metric labels are bounded enums/known consumer codes; delivery IDs, event IDs, customer IDs and arbitrary routes are not metric labels.

## Operational gate

Repository instrumentation alone does **not** prove alert delivery. Production acceptance still requires the approved observability backend to evaluate the policy, alert routing to reach the real on-call destination, and a failure drill that stops or isolates a relay/consumer while the database remains healthy.

No new alert threshold or provider is invented by this implementation.

## Validation

- API lint/typecheck and 61/61 unit tests PASS.
- Observability preflight validates all required metric names.
- PostgreSQL integration suite passes 23/23.
- Integration coverage inserts isolated pending/dead-letter fixtures and proves pending count, dead-letter count and oldest outstanding age through the runtime read connection.
- Full worker/media integration remains PASS with relay monitoring enabled.
