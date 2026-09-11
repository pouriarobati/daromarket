# 0016 — PostgreSQL jobs and transactional outbox

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/search-cache-jobs.md); [version/support evidence](../architecture/technology-research.md).

## Context

Media/provider work should not hold request/DB locks; reliable post-commit effects are required without demonstrated stream infrastructure needs.

## Decision

For each operation requiring durable async follow-up, BEGIN on one PostgreSQL connection → mutate business data → insert OutboxEvent and required Audit → COMMIT together. After commit: Outbox Relay → pg-boss 12 → at-least-once-safe consumer. pg-boss is an execution queue, not an outbox substitute; a successful business commit must leave its durable event recoverable even if the process dies before enqueue.

## Alternatives Considered

BullMQ/Redis; Kafka; cron-only dispatch; bespoke durable queue.

## Reasons

NOTIFY-001, PAY-002, ANALYTICS-001 and NFR-INT/OBS favor durable retry using existing PostgreSQL. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Jobs share database capacity/failure domain; library queue schema migrations need review.

## Consequences

Publishers own event meaning; infrastructure owns append/relay/delivery bookkeeping; consumers own effect receipts. The [outbox contract](../architecture/search-cache-jobs.md#background-jobs-and-outbox) specifies immutable event/resource/type/version/payload/UTC/correlation fields, per-consumer delivery states, bounded retries, revision guards, poison-event handling and replay-safe retention. Commit local effect plus deduplication receipt atomically. External effects need provider idempotency or ambiguity/reconciliation. Do not age-delete unresolved work or mark enqueue as completion. Crash after enqueue or effect commit may cause redelivery; required recovery tests prove no dual-write loss. Isolate payment/OTP concurrency and audit manual resolution/replay.

## Revisit When

Measured contention, throughput, support/compatibility or fault-isolation evidence justifies another execution mechanism after tuning. Removing the outbox additionally requires a reviewed ADR and formal proof that queue persistence participates atomically in every owning business transaction, including commit/rollback/crash cases; same database or a library delivery claim is not proof. Exact pg-boss/PostgreSQL/Node compatibility and controlled queue migrations are Phase 04 gates.
