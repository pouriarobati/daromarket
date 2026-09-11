# 0013 — Object storage and media upload

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/media-architecture.md); [version/support evidence](../architecture/technology-research.md).

## Context

Admin must directly upload/reorder/associate images; original design assets and product binaries cannot become mutable app filesystem dependencies.

## Decision

S3-compatible private quarantine/originals, scoped direct upload intents, backend validation, Sharp worker derivatives and immutable CDN delivery.

## Alternatives Considered

App local disk; DB large binaries; CMS-owned media; unrestricted remote image proxy.

## Reasons

CAT-MEDIA-001, ADMIN-MEDIA-001 and NFR-SEC/PERF require safe, replica-independent product media. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

S3 provider compatibility and multi-system lifecycle/orphan recovery add operations.

## Consequences

PostgreSQL owns metadata/lifecycle; S3 owns bytes, with no cross-system atomic upload claim. Pin source version before decode, enforce limits and publish only guarded ready manifests. Processing state + OutboxEvent commit together before relay/pg-boss. Phase 03 must model uploaded-object/failed-DB, processing/manifest failures, orphan recovery and atomic variant-media reassignment. Attachment and deletion share transactional state/reference guards; deletion claims prevent new references before external cleanup, protecting replacement and historical objects.

## Revisit When

Provider capabilities/latency/cost fail tests, new file classes need stronger controls, or Sharp/native-runtime support/security/compatibility fails the Phase 04 spike after supported fixes. Preserve first-party metadata ownership and recoverable object lifecycle across any adapter change.
