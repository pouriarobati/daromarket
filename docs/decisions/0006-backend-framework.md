# 0006 — Structured first-party backend

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/domain-architecture.md); [version/support evidence](../architecture/technology-research.md).

## Context

The project has many domain owners and repeated validation/auth/audit needs, but no existing application framework.

## Decision

NestJS 12 with Fastify 5 transport, plain domain logic and explicit application/adapters.

## Alternatives Considered

Direct Fastify; Express with manually assembled conventions; off-the-shelf commerce core (excluded).

## Reasons

API-001/002, OPS-001 and NFR-MAINT-001 justify consistent DI/modules/guards without inventing business models. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Nest conventions and adapter/version compatibility add work compared with a minimal server.

## Consequences

Keep core/platform compatible, restrict global modules, use plain injectable ports. No mandatory CQRS framework, service mesh or event sourcing.

## Revisit When

Framework overhead measurably obstructs testing/performance, support/security changes invalidate the family, or the Phase 04 exact-version Nest/Fastify/Node/compiler spike fails after supported within-family fixes. Keep domain ownership and REST boundaries through any reviewed replacement.
