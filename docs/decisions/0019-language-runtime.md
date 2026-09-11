# 0019 — TypeScript and production Node LTS

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/technology-research.md); [version/support evidence](../architecture/technology-research.md).

## Context

No runtime is installed/selected in previous phases. Both React interfaces and first-party backend need maintainable contracts and tested provider adapters.

## Decision

TypeScript 6.x as the initial implementation compiler with Node.js 24 LTS; SQL is backend persistence language, existing Python stays discovery tooling. Supported version families are selected now; exact pins await the mandatory Phase 04 compatibility matrix and committed lockfile before feature development.

## Alternatives Considered

C#/.NET 10 LTS; Java; Python API; Bun/Deno; TypeScript 7 native compiler immediately.

## Reasons

NFR-MAINT/I18N and API-001 favor one application language. Node 24 has verified LTS runway; TypeScript 7.0 lacks the programmatic compiler API needed by parts of tooling. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Node needs CPU isolation and runtime validation; TypeScript 6 forgoes 7 speed until compatibility is verified. No local hiring advantage is asserted.

## Consequences

TypeScript 7.0 is native and stable but lacks the programmatic compiler API expected by portions of the tooling ecosystem. Do not prematurely migrate merely because a newer major exists. Prove the exact Next/React/Nest/Fastify/Vite/Router/SQL/OpenAPI/Ajv/pg-boss/OTel/lint/test combination through the [Bootstrap matrix](../architecture/technology-stack.md#mandatory-phase-04-compatibility-matrix), then commit exact dependency resolution in the lockfile. No silent latest or install in Phase 02. Contract/runtime validation and SQL invariants remain essential.

## Revisit When

Evaluate TypeScript 7.1+ when a stable programmatic API is available, lint/tooling ecosystem compatibility is confirmed, Next/Nest/build integration passes and migration has no semantic/type regressions. All conditions require recorded compatibility-spike evidence; do not infer them from the release number. Node support/security lifecycle or actual team/provider/performance evidence may separately justify a runtime review through an updated ADR.
