# 0008 — SQL access and migration control

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/commerce-data-architecture.md); [version/support evidence](../architecture/technology-research.md).

## Context

No ORM exists. Complex faceted reads and transactional stock/payment operations need inspectable query/lock behavior.

## Decision

Kysely 0.29 with node-postgres 8 and backend-owned reviewed ordered migrations.

## Alternatives Considered

Prisma; Drizzle; raw pg only.

## Reasons

DISC-001 and NFR-INT-002 favor explicit SQL and transactions with useful static typing and raw SQL escape hatch. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

More explicit row mapping/schema typing than generated ORM models; Kysely 0.x changes require careful pinning.

## Consequences

No automatic schema sync/destructive startup migrations, eager graph loading or N+1 lists. Review query plans and migrations against real PostgreSQL in isolated CI.

## Revisit When

Measured mapping/maintenance burden, loss of maintained support or unsupported SQL/runtime behavior outweighs explicit query control. A Phase 04 Kysely/pg/Node/compiler/PostgreSQL query or migration failure must first be resolved within the selected families; changing the access layer requires recorded evidence, not a silent bootstrap substitution.
