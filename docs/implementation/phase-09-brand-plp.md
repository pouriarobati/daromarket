# Phase 09 Brand PLP

Status: **Complete (PASS) for the supported Brand archive/listing subset.**

## Decision and scope

Post-08 prioritization selected the already-defined Brand listing capability before broader facets or Cart. This is not a newly invented page type: the current-site discovery observed Brand archives, Brand is a Must Have Catalog capability, `storefront.route` already resolves `brand`, and the normative Storefront contract already defines `storefront.brand`.

Phase 09 closes the runtime gap where a resolved Brand route previously ended in Storefront 404.

Delivered scope:

- public `storefront.brand` endpoint at `/api/v1/storefront/brands/{id}/page`;
- active Brand identity and exact published Product total;
- canonical ProductCard grid using authoritative Catalog/Pricing/Inventory facts;
- server pagination and the Phase 08 `priceAsc` / `priceDesc` ordering;
- explicit successful empty Brand state;
- SSR metadata/canonical/indexability from the Brand route owner.

Brand pages do not gain unsupported editorial, logo, trust, campaign or merchandising content.

## Data and ownership

Catalog owns Product-to-Brand association and Brand lifecycle. A public Brand page requires an active Brand and an active owned SEO route. Only published Products whose `brand_id` matches the Brand are candidates.

Pricing and Inventory remain authoritative through the existing ProductCard hydration path. Brand listing does not copy commercial facts into a new projection.

Price sorting uses the same Phase 08 rule: minimum current selling amount among enabled SKUs before pagination, unpriced Products last, Product ID as stable tie-break. Without explicit sort the existing backend fallback remains `updated_at DESC, id DESC` and is not relabelled as “newest”.

## Storefront behavior

The existing catch-all route now dispatches resolved Brand owners to `storefront.brand` instead of treating them as unsupported.

Brand UI reuses the established PLP layout primitives, ProductCard and DiscoverySort. Query ownership matches Category listing: `page` and the two price sort values are allowed; `selectedSkuId`, unknown keys, arrays and invalid sort values remain rejected.

Pagination preserves sort state, and changing sort navigates to page 1. No client-side reordering or hidden hydration request is introduced.

The executable BrandPage contract intentionally contains Brand identity, items, pageInfo, facets and SEO; no fabricated breadcrumb is added because the normative Brand contract does not provide one.

## SEO

Unsorted Brand archive pages use the route-owned SEO title, description, canonical and indexability. Page >1 receives its deterministic page canonical/title behavior.

Brand price-sort variants follow the Phase 08 policy: `noindex,follow` with deterministic self canonical including normalized `sort` and optional `page`. No sitemap policy, legacy redirects or curated indexable Brand landing rules are invented here.

## Explicit exclusions

- Brand filter/facet controls on Category/Search;
- Brand logo/media/content fields not present in BrandPage;
- Brand-specific merchandising, ranking or sponsored placement;
- availability/attribute/discount filters;
- explicit newest/bestseller semantics;
- Home Brand tiles or Shell navigation changes;
- Cart, Checkout, customer identity, Payment or final-payable rules;
- new database migration, dependency or external Search/cache service.

## Validation summary

Contract generation, API lint/typecheck and 8 tests pass. Storefront lint/typecheck and 40 tests pass. The real PostgreSQL/S3 integration suite passes 7/7 and verifies a 24-Product Brand archive, bounded query count, exact count, route canonical, price sorts and invalid-sort rejection.

Production Storefront build and Chrome Shell/Search/Product Discovery browser suites pass. The Shell harness exercises Brand H1/count/ProductCards, pagination, canonical, sort state, `noindex` sorted variants and invalid Brand sort handling.

See [Phase 09 validation](../testing/phase-09-validation.md).
