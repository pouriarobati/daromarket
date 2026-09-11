# 0002 — Modular monolith

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/domain-architecture.md); [version/support evidence](../architecture/technology-research.md).

## Context

Discovery mapped business domains, but no service topology existed. Checkout requires consistent order, inventory and payment intent; no independent domain scale or team constraints were measured.

## Decision

Use one modular backend and PostgreSQL transaction boundary, with API and worker process roles from the same artifact.

## Alternatives Considered

Microservices; an unstructured single application; event-sourced distributed core.

## Reasons

Local atomicity and explicit module ownership best satisfy API-002, INV-002, PAY-002 and NFR-MAINT-001. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Backend release remains coordinated and the database is a central capacity/failure boundary.

## Consequences

Use public module interfaces and workflow composition; no circular imports or cross-owner repositories. External effects use outbox/reconciliation, not distributed transactions.

## Revisit When

Revisit only when clear domain ownership, measured scaling/fault-isolation needs or independent deployment/team-release evidence shows the modular monolith cannot meet agreed objectives after reasonable tuning. Document the specific extraction boundary, transaction/event consequences and operational cost in a new reviewed ADR; module count or fashion alone is insufficient.
