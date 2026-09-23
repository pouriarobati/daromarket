# Phase 11 Technical SEO Sitemap / Robots Foundation

Status: **Complete (PASS) for the current Product / Category / Brand sitemap subset.**

## Prioritization

Post-10 prioritization compared broader facets/filtering, Home composition and Cart against Technical SEO readiness.

- Cart remains blocked by unresolved transaction policy such as reservation, tax/final payable, fulfillment and guest/customer rules.
- Availability filtering is not activated because the normative filter value `purchasable` is semantically different from the current informational slice where `purchasable=false` while stock may still be available.
- Attribute facet application/count semantics are not yet executable enough to ship without inventing OR/AND and count behavior.
- Home composition remains gated by a governed `HomeView`/curation contract.

The existing SEO architecture already defines authoritative sitemap eligibility and therefore provides the least ambiguous next production capability.

## Phase 10 correction carried forward

**Previous decision:** Phase 10 treated `NavigationView.brands` as the runtime authority for Homepage Brand discovery.

**Observed gap:** the Storefront UI and browser fixture supported Brands, but the real `storefront.navigation` workflow still returned `brands: []`.

**Reason for change:** fixture-only evidence did not prove the production API data path.

**New implementation:** `storefront.navigation` now returns active Brands that own active routes, alongside routed active Categories, with a combined 200-node bound.

**Trade-off:** Brand ordering is deterministic `name,id`; it is intentionally not a merchandising priority or featured-Brand ranking.

## Sitemap authority

The API is the only sitemap membership authority. Storefront never reads PostgreSQL directly.

An eligible Product URL requires:

- active Product route claim of kind `product`;
- `seo_metadata.indexable=true` for that route;
- Product lifecycle `published`.

An eligible Category or Brand URL requires the equivalent active owner route, indexable SEO metadata and active owner lifecycle.

Redirect claims, retired routes, noindex metadata, draft/unpublished Products and inactive Category/Brand owners are excluded by the membership query itself.

Membership is evaluated on every API read; no stale sitemap cache or Search projection is an eligibility source.

## Public API

Two bounded public read operations are added:

- `storefront.seo.sitemap.summary` returns exact current eligible counts for Product, Category and Brand.
- `storefront.seo.sitemap.routes` returns one deterministic owner-kind partition, ordered by normalized path then route ID.

Partitions are capped at **10,000 URLs**. The sitemap index only emits non-empty partitions. A direct request for an empty or out-of-range partition returns 404.

The 10,000-URL limit is intentionally below the protocol/search-engine maximum and keeps response size/query cost bounded; it is not a claim about current catalog scale.

## Storefront routes

Dynamic no-store routes are now available:

- `/robots.txt`
- `/sitemap.xml`
- `/sitemaps/{product|category|brand}/{page}`

`robots.txt` contains an unrestricted `User-agent: *`, `Allow: /`, and one absolute Sitemap directive derived from `DARO_PUBLIC_ORIGIN`. It does not add speculative crawl blocking.

`sitemap.xml` is a sitemap index over current non-empty partitions. Partition responses are XML URL sets using only canonical owner paths supplied by the API.

Search, faceted/sorted query URLs, utilities, Cart/Account and test/foundation surfaces are not sitemap candidates. Home is also omitted in this phase because a first-party Home canonical/indexability DTO is not yet executable.

`lastmod` is intentionally omitted. The architecture requires meaningful content-change time rather than sitemap generation time, and that cross-owner timestamp contract is not currently available.

Temporary API/dependency failures return 503 rather than fabricated empty sitemap membership. Storefront responses are `no-store` so current route eligibility is re-evaluated.

## Current external guidance check

Current Google crawling documentation continues to support an absolute `Sitemap:` URL in `robots.txt` and distinguishes crawl blocking from indexing controls. This phase does not use robots.txt as a noindex mechanism and keeps noindex URLs crawlable when they are linked elsewhere.

## Explicit exclusions

- final SEO migration/redirect map or legacy URL retirement;
- Content/article sitemap until the public Content runtime is implemented;
- Search/facet/sort sitemap entries;
- Home sitemap entry until Home SEO ownership is executable;
- image/video/news sitemap extensions;
- fabricated `lastmod`, priority or changefreq values;
- sitemap CDN/application caching policy beyond current no-store correctness baseline;
- Search Console submission/deployment.

## Validation summary

Contract generation and generated client/schema consistency pass. API lint/typecheck and **8/8** API tests pass. Storefront lint/typecheck and **45/45** tests pass.

The real PostgreSQL/S3 integration suite passes **7/7** and verifies real Brand navigation, current sitemap membership for the phase fixture, invalid/out-of-range request handling, and immediate noindex exclusion while the direct Brand page remains resolvable.

The production Next.js build exposes all three SEO routes as dynamic. Chrome 153 Shell/Home, Search and Product Discovery browser suites pass; the Shell harness exercises robots/sitemap HTTP content types, canonical host output, partitions, 404 boundaries, no `lastmod`, no-store and outage-safe 503.

See [Phase 11 validation](../testing/phase-11-validation.md).
