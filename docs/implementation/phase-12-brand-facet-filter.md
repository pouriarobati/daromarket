# Phase 12 Brand Facet / Filter

Status: **Complete (PASS) for the supported single-select Brand facet subset.**

## Decision and scope

Post-11 filtering readiness still leaves availability and attribute semantics unresolved. Brand is the first executable facet because Product already has one authoritative `brand_id`, Brand lifecycle is owned by Catalog, and Category/Search can count it without inventing commerce semantics.

Phase 12 enables one optional `brandId` filter on Category PLP and product Search. It does not activate the generic `facets` array or imply that other facet families are ready.

Supported behavior:

- single-select Brand only;
- active Brand validation at the API boundary;
- disjunctive Brand counts over the unfiltered base result set;
- selected Brand retained with count `0` when it yields no current results;
- maximum 100 Brand values per response;
- filter application before pagination;
- existing `priceAsc` / `priceDesc` state composes with Brand filtering.

## Query and count semantics

Category base membership remains published Products in the requested Category subtree. Search base membership remains the Phase 07 search predicate and eligibility rules.

`brandFacet.values[].count` is calculated before applying the selected Brand. This lets the user switch Brands without counts collapsing to the active Brand only. Counts include only active Brands that actually own matching Products.

When an active selected Brand has zero matches, it is still returned in the facet with count `0` so the UI can explain and clear the active filter. An unknown, malformed or inactive Brand filter fails closed.

Brand filtering does not change Search retrieval relevance when no Brand is selected, and it does not alter Phase 08 price-sort authority.

## Storefront contract

Category accepts `page`, `sort` and `brandId`; Product and Brand archive routes reject `brandId`. Search accepts `q`, `page`, `sort` and `brandId`.

The shared server-compatible `BrandFacet` uses native `<details>`, links and semantic navigation. Selecting or clearing a Brand resets to page 1. Pagination and sorting preserve the active Brand.

## SEO policy

Filtered Category URLs are `noindex,follow` and receive deterministic self canonicals containing normalized `brandId`, optional `sort` and optional `page`. Unfiltered Category behavior is unchanged.

Search remains `noindex,follow` under the existing Search policy regardless of Brand state. Brand-filter query URLs are not added to sitemaps.

## Explicit exclusions

- multi-select Brand OR semantics;
- Brand facet on Brand archive pages;
- availability, attribute, ingredient, audience, price-range or discount facets;
- facet-count caching or external Search infrastructure;
- curated/featured Brand priority;
- indexable faceted landing pages;
- Cart/Checkout or purchase eligibility changes;
- new database migration or dependency.

## Validation summary

Contracts, API/Storefront lint and typecheck pass. Storefront Node tests pass **50/50**. Real PostgreSQL/S3 integration passes **7/7**, including disjunctive count=24, selected zero-result Brand retention, Category/Search filter application and unchanged bounded PLP query count.

Production build plus Chrome Shell/PLP and Search browser suites pass, including Brand filter URL state, noindex/canonical behavior, zero-result recovery, invalid Brand rejection and responsive target checks.

See [Phase 12 validation](../testing/phase-12-validation.md).
