# 0003 — Monorepo and independent applications

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/application-boundaries.md); [version/support evidence](../architecture/technology-research.md).

## Context

No apps/repository tooling were selected. SEO-critical public delivery and privileged operations require distinct release/security policies while sharing contracts.

## Decision

Option A: independent Storefront, Admin and API in a pnpm workspace monorepo; worker reuses backend artifact.

## Alternatives Considered

Coupled Storefront/API with separate Admin; all-in-one app; multiple repositories; immediate Nx/Turborepo.

## Reasons

OWN-001, ADMIN-SEC-001 and NFR-MAINT-001 favor visible shared changes with isolated host/bundle/runtime boundaries. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

An additional HTTP boundary and multiple build pipelines need compatibility tests.

## Consequences

Shared generated contracts, tooling and proven presentation utilities only. Database/domain internals stay backend-private. No application directories are created in this phase.

## Revisit When

Build metrics justify orchestration, team governance/deployment evidence warrants repository separation, or pnpm/runtime support or unresolved exact-version workspace compatibility invalidates the tooling choice. Repository convenience cannot remove independent app contracts or expose backend internals.
