# 0012 — Conservative commerce caching

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/storefront-seo-architecture.md); [version/support evidence](../architecture/technology-research.md).

## Context

Discovery found offers/stock/prices and a suspicious structured-data date; cache freshness requirements are not measured.

## Decision

No shared mutable commerce HTML/RSC/API cache at MVP. Request-local deduplication plus immutable static/media HTTP/CDN caching; no Redis.

## Alternatives Considered

Mutable ISR/CDN stale-while-revalidate; immediate Redis; in-process shared offer/session cache.

## Reasons

PRICE-002, INV-001, SEO-DATA-001 and NFR-SEC-002 prioritize consistent offers and private state. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

More origin SSR/database work and less cache resilience during an origin outage.

## Consequences

One snapshot for UI/meta/JSON-LD; next origin request reads committed state; open browsers revalidate before purchase. Expiry checked on read, not only scheduled jobs.

## Revisit When

Revisit no Redis only when measurements demonstrate distributed ephemeral state, caching or rate-limiting needs that PostgreSQL, ingress controls and existing infrastructure cannot adequately serve after tuning. Separately, adding mutable commerce caching requires an approved measured freshness bound and durable invalidation/version contract preserving UI/metadata/offer consistency. Choosing Redis never by itself authorizes stale prices, stock or sessions.
