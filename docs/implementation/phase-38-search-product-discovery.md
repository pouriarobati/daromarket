# Phase 38 — Search & Product Discovery

Status: implemented.

## Scope

- Persian-normalized public product search remains backed by the Search projection.
- Added brand and category facets with counts.
- Added exact min/max price filtering at the IRR domain boundary.
- Storefront exposes price filters in Toman and converts exactly at the server boundary.
- Added in-stock-only filtering using current inventory availability.
- Added newest, price ascending and price descending sorting.
- Filter/sort state is preserved across pagination and facet changes.
- Search result and zero-result events are recorded through a dedicated public analytics endpoint.
- Search pages remain noindex/follow; faceted search URLs do not become SEO landing pages.

## Business / architecture boundaries

- Search ranking does not mutate Catalog ownership.
- Search filters only expose active/published entities.
- Search analytics stores normalized query, result state/count and bounded filter metadata; no customer PII is stored.
- Price arithmetic uses integer IRR only; no floating-point money conversion is introduced.
- Product availability is derived from active inventory accounts and reservations.

## Validation targets

- API and Storefront typecheck.
- Storefront production build.
- Contract generation/check.
- Integration coverage for category facet, price range, availability, newest sort, invalid ranges and search analytics.
- Migration validator and full integration regression suite.

## Validation result

- API typecheck: pass.
- Storefront typecheck: pass.
- Storefront production build: pass.
- Changed-file ESLint: pass.
- Integration suite: 9/9 pass after applying migration 0024 to the integration database.
- Migration validator: pass for clean install, partial-to-latest upgrade and repeat no-op.
- Storefront workspace test command still exposes pre-existing Phase 31/35 NodeNext/Next type-resolution errors in untouched Cart/Account files; the new Search fixture/schema regression was corrected in this phase.
