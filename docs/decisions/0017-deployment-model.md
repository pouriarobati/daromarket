# 0017 — Portable container deployment

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/deployment-architecture.md); [version/support evidence](../architecture/technology-research.md).

## Context

No host/traffic/SLO is confirmed. Iranian network and provider availability require validation; Next does not require Vercel.

## Decision

Linux OCI/Docker containers on regional VM/container infrastructure, private PostgreSQL/storage, separate app origins and worker capacity.

## Alternatives Considered

Vercel-mandatory proprietary hosting; bare app VM installs; immediate Kubernetes.

## Reasons

OWN-001, NFR-AVAIL/SCALE/REC/OBS support portable builds, operational controls and recoverable data. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Daromarket retains patching/release/backup responsibility and provider procurement gates.

## Consequences

Immutable artifacts, least privilege, environment separation, compatibility rollout, restore rehearsal and OTLP-compatible observability. No deployed infrastructure in Phase 02.

## Revisit When

Actual availability/load/operations capacity, regional provider evidence or container/OS/observability support/security constraints demonstrate another orchestration/host model is needed. Exact image/runtime and OTel API/SDK/exporter compatibility must pass the Bootstrap/deployment gates; adding Kubernetes or a vendor-only runtime requires evidence and trade-offs.
