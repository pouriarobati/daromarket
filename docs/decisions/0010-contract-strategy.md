# 0010 — Contract-first OpenAPI and generated clients

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/api-contracts.md); [version/support evidence](../architecture/technology-research.md).

## Context

Workspace type sharing alone would allow runtime coupling and would not validate requests.

## Decision

OpenAPI 3.1 + JSON Schema 2020-12 as reviewed external contracts; openapi-typescript 7 generation, Ajv 8 runtime validation, thin fetch clients.

## Alternatives Considered

Handwritten duplicate DTOs; shared backend TypeScript entities; OpenAPI 3.2 now; decorator-only contract inference.

## Reasons

API-001/002 and NFR-MAINT-001 require both runtime validation and compatible deployability; 3.1 matches verified generation tooling. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Contract maintenance/generation and behavior tests are required; no automatic proof of business invariants.

## Consequences

No dual independent schema sources. Phase 04 must prove reproducible OpenAPI artifact/client generation and Ajv 2020-12 integration with the exact compiler/framework versions, then commit accepted pins in the lockfile before feature work. Compare contract changes, test N/N-1 consumers and actual response serialization.

## Revisit When

A required specification feature and confirmed generator/validator/consumer support warrant 3.2; contract ownership/versioning remains. Loss of maintained tooling or unresolved exact-version OpenAPI/Ajv/compiler integration is also a trigger after within-family remedies, not permission for duplicate schema sources.
