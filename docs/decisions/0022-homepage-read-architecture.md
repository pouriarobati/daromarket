# 0022 — Bounded homepage aggregate read

Status: Accepted.

Date: 2026-09-26.

## Context

The published Homepage Template can compose banners, banner lists, Product Collections, landing rows, Categories and Brands. A naive implementation can grow both response size and database work with every section. Product Collections also contain mutable price, promotion and inventory facts, so the Home response is a commerce read rather than a cacheable static CMS document.

Existing decisions already require one bounded page DTO, one coherent primary-database snapshot for mutable commerce facts, dynamic no-store rendering at MVP, and no shared mutable HTML/RSC/API cache. Those decisions remain authoritative.

## Decision

GET /api/v1/storefront/home remains the single Storefront page-aggregate contract. It is not replaced by one browser request per section.

The API reads the published composition and all mutable commerce data inside one read-only REPEATABLE READ transaction. Product Collection membership is resolved per collection because ordering/policy belongs to that collection, then the union of returned Product IDs is hydrated once for Catalog, Pricing, Promotion, Inventory, routes, Brand and Media facts. Static merchandising references are batch-read rather than loaded with per-item queries.

Publication has an explicit composition safety budget. Runtime applies the same per-section caps defensively so an old or inconsistent published revision cannot create an unbounded response.

Initial safety bounds:

| Scope | Default | Hard maximum |
| --- | ---: | ---: |
| Enabled sections | — | 16 |
| Product cards across Home | — | 48 |
| Banner/Landing/collection-lead media items across Home | — | 48 |
| Category/Brand navigation items across Home | — | 96 |
| Mega banner | 1 | 1 |
| Banner | 1 | 1 |
| Banner list | 6 | 12 |
| Product Collection | 8 | 8 |
| Landing row | 6 | 12 |
| Category row | 12 | 24 |
| Brand row | 12 | 24 |

For landing_row, maxItems limits rendered landing cards after the selected Landing resources are expanded; it does not mean “number of Landing resources to expand”.

These numbers are architecture safety bounds, not a claimed performance SLA. They are deliberately conservative until representative production catalog size, page-weight and traffic measurements exist.

## Alternatives rejected

- **Unbounded single response:** simplest contract but allows response/query cost to grow with merchandising configuration.
- **Request per section / browser lazy hydration by default:** reduces the first JSON response but creates request fan-out, independent commerce snapshots and weaker SSR/SEO behavior.
- **Shared Home snapshot/CDN cache including ProductCard commerce facts:** conflicts with the accepted freshness contract for price, stock and promotions until a measured freshness budget and durable invalidation/version mechanism are approved.

## Consequences

- Home response size and rendered item count have predictable upper bounds controlled before publication.
- Current price, inventory and promotion facts remain coherent within one response.
- Product sections preserve their individual ordering while sharing one authoritative hydration pass.
- Static/media files remain eligible for immutable CDN/browser caching; mutable Home JSON/HTML remains no-store.
- Admin may keep an otherwise valid draft that exceeds publication policy, but Publish fails closed with a specific conflict reason until the composition is brought within budget.
- The Storefront defensively clamps legacy published values even if they predate the publication guard.

## Revisit when

Revisit the numerical limits only with representative response-byte, SQL-latency, SSR-duration and Core Web Vitals evidence. Revisit section-level deferred loading only if measurements show the bounded aggregate is still insufficient and a new contract preserves SEO plus explicit commerce freshness semantics.
