# 0004 — Storefront SSR framework

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/storefront-seo-architecture.md); [version/support evidence](../architecture/technology-research.md).

## Context

Discovery found indexable product/category/brand/content pages and SEO inconsistencies. A client-only implementation would not satisfy crawlable HTML.

## Decision

Next.js 16 App Router with React 19.3; server components by default, narrow client interactions and explicit no-store mutable commerce reads.

## Alternatives Considered

React Router SSR framework; client-only React SPA.

## Reasons

NFR-SEO-001, SEO-META/DATA-001 and STO-001 favor integrated SSR, metadata and limited client JavaScript. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Framework/RSC security patching, caching expertise and an origin SSR process are required.

## Consequences

Browser → Next server → Backend API → Domain/Application → PostgreSQL; no Storefront DB/domain access. Initial SEO-critical content is server fetched, with no browser waterfall. Client components receive only needed interaction fields/actions. Resolve route/status before streaming; one response DTO supplies UI and structured data. Approved designs remain absent. Exact Next/React/Node/TypeScript versions require the Phase 04 compatibility matrix before feature work.

## Revisit When

Measured portability/performance constraints, framework support/security changes or a failed exact-version Next/React/Node/compiler compatibility spike that cannot be resolved within the selected families invalidate the stated advantages. A newer major alone is insufficient.
