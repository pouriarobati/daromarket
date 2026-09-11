# 0005 — Dedicated Admin frontend

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/api-contracts.md); [version/support evidence](../architecture/technology-research.md).

## Context

First-party operational requirements include forms, stock/price edits and authorized history; private Admin has no SEO requirement or approved visual sources.

## Decision

Separate React 19.3 + Vite 8.3 + React Router 8.3 client/data application on an independent Admin origin.

## Alternatives Considered

A second Next.js app; one shared public/Admin bundle; a domain-owning Admin/CMS platform.

## Reasons

ADMIN-DATA/ORDER/SEC/WORK requirements favor private workflow reliability and static delivery without another SSR server. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Two frontend build/routing conventions; Daromarket must implement operational screens and accessibility.

## Consequences

API remains authoritative for capabilities, validation and transitions. Same-origin Admin ingress fronts the independent API; Phase 03 must freeze the complete cookie/session/CSRF/CORS/Origin/revocation/RBAC/audit contract before UI work. Keep desktop workflow productivity and safe narrow-screen behavior, with no pixel design claim. Exact React/Vite/Router/compiler compatibility must pass the Phase 04 gate.

## Revisit When

A concrete server-rendered Admin requirement, measured maintenance cost, loss of supported dependencies or unresolved React/Vite/Router/compiler compatibility justifies a reviewed change. Do not merge security realms or reopen the framework solely for a newer release.
