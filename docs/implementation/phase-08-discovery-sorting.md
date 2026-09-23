# Phase 08 Product Discovery Sorting

Status: **Complete (PASS) for the supported server-side price-sorting subset.**

## Decision and scope

Post-07 prioritization selected bounded Product Discovery sorting ahead of Cart/Checkout. Cart still depends on unresolved Class C policy for guest/customer eligibility, reservation lifecycle, tax/final-payable calculation and fulfillment. Full facets also require executable facet data/count contracts. Price sorting can be implemented now from existing authoritative Pricing state without inventing those policies.

Phase 08 enables only:

- `priceAsc` — current base/sellable price, low to high;
- `priceDesc` — current base/sellable price, high to low.

The existing Category fallback order remains unchanged and is not relabelled as “newest”. Search without an explicit price sort retains the Phase 07 exact/prefix/tsvector relevance order.

## Data authority and ordering

Sorting is executed in PostgreSQL before pagination. It does not reorder one browser page.

For each Product, the sort key is the minimum current selling amount among enabled SKUs, matching the approved Search contract. Money remains exact IRR `numeric(38,0)` in the owner data path. No float or Toman presentation value participates in ordering.

Products without a current enabled-SKU selling amount sort after priced Products in both directions. Product ID is the stable tie-break. Pricing remains authoritative; Search projection contains no price authority.

## API and Storefront contract

The executable OpenAPI for `storefront.category` and `storefront.search.products` now accepts only `sort=priceAsc|priceDesc`. Invalid sort values fail request validation.

Category keeps route ownership explicit:

- Category accepts `page` and the two price sort values.
- Product rejects `sort` as a public route-state mismatch.
- changing sort resets navigation to page 1;
- pagination preserves the active sort.

Search accepts `q`, `page` and the same two price sort values. The original query is preserved in sort and pagination links.

The shared `DiscoverySort` presentation is server-compatible and uses native anchors. There is no client-only sorting state, hydration dependency or duplicated commercial calculation.

## SEO policy

Unsorted Category pagination keeps the existing indexability/canonical behavior.

A Category price-sort URL is intentionally `noindex,follow` and receives a deterministic self canonical containing normalized `sort` and, when applicable, `page`. This avoids treating arbitrary sorted variants as independent organic landing pages while keeping the requested state unambiguous.

Search remains `noindex,follow` under the Phase 07 policy and does not gain Search canonicals or sitemap entries.

## Explicit exclusions

Phase 08 does not activate Brand, availability, attribute, ingredient, audience, discount or other facets. It does not add an explicit “newest” option because the current `updated_at DESC, id DESC` browse fallback has no approved merchandising/newness meaning.

It also excludes:

- autocomplete, suggestions and fuzzy Search changes;
- relevance tuning or paid/curated ranking;
- discount badges or inferred promotion eligibility;
- client-side sorting;
- Cart, Checkout, tax/final payable, reservation or Payment;
- new database migrations, dependencies, Redis or external Search infrastructure.

## Architecture consequences

The implementation remains inside the existing modular monolith and current Storefront/API boundary. Category and Search select Product IDs in authoritative order first, then reuse existing bounded ProductCard hydration.

No ProductCard money or availability semantics change. Exact IRR→Toman conversion remains presentation-only after retrieval.

No new index is introduced in this phase. The local integration fixture verifies bounded behavior, but representative production cardinality/traffic is still required before claiming a price-sort latency SLO or planner shape at scale.

## Validation summary

Contract generation, API lint/typecheck and 8 tests pass. Storefront lint/typecheck and 37 tests pass. The real PostgreSQL/S3 integration suite passes 7/7, including Category and Search price sorting across a 24-Product page and invalid-sort rejection.

The production Storefront build passes. Chrome 153 Shell/PLP, Search and Product Discovery browser suites pass, including query-state preservation, sort controls, Category sort `noindex`, deterministic canonical URLs, 44px targets and responsive reflow.

See [Phase 08 validation](../testing/phase-08-validation.md) for reproducible commands and remaining limits.
