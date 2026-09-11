# 0007 — Transactional PostgreSQL

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/commerce-data-architecture.md); [version/support evidence](../architecture/technology-research.md).

## Context

Catalog relationships, order history and last-unit races require constraints/transactions. Internal legacy stock/money model is unknown.

## Decision

PostgreSQL 18 as authoritative commerce database; primary reads for current offers and commitments.

## Alternatives Considered

MySQL relational database; document-first MongoDB; beta PostgreSQL major.

## Reasons

CAT-VAR/TAX-001, INV-002 and NFR-INT-001/002 need referential and transactional integrity. PostgreSQL has verified support through November 2030. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Central write/capacity/failure domain; managed regional availability and operations require validation.

## Consequences

Bound pools, review indexes/migrations, require WAL/PITR/restore tests. JSONB only where appropriate; no large image blobs. Money/seller/stock granularity remain gated.

## Revisit When

Measured load, verified host constraints, supported-version lifecycle/security limits or approved availability requirements require topology changes after appropriate tuning. Validate the pg/Kysely/pg-boss combination in Phase 04; a newer database major or an untested provider claim is not contradictory evidence.
