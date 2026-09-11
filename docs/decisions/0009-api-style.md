# 0009 — REST API style

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/api-contracts.md); [version/support evidence](../architecture/technology-research.md).

## Context

Independent public/Admin consumers and possible future integrations need predictable transport and error semantics.

## Decision

REST/JSON over HTTPS, /api/v1, resource-oriented operations plus explicit subordinate command resources.

## Alternatives Considered

GraphQL; tRPC/RPC; frontend calls to domain functions.

## Reasons

API-001, ORDER-003 and NFR-MAINT-001 support observable bounded operations, HTTP semantics and independent clients. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Aggregate read endpoints need deliberate design; REST alone does not ensure authorization or prevent chatty calls.

## Consequences

Use Problem Details, validated allowlisted filters, explicit pagination, revisions/idempotency and separate public/customer/staff policies.

## Revisit When

Actual client query diversity demonstrates that another API style improves outcomes enough to justify governance complexity.

