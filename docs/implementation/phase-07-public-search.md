# Phase 07 Public Product Search

Status: **Complete (PASS) for the supported product-only Search subset.**

## Scope

Phase 07 activates the previously gated public Product Search capability without introducing a second commerce authority. The Storefront exposes a server-rendered `/search` route and the API exposes `storefront.search.products` at `GET /api/v1/storefront/search/products`.

The current scope is deliberately product-only. Search retrieves Product IDs from the synchronous PostgreSQL Search projection, then hydrates ProductCard identity, route, media, Brand, current Pricing and Inventory from the existing owner modules in the same request flow. Search index data never authorizes sale, final payable price or stock.

## Query contract

- `q` is optional and bounded to 200 Unicode code points at both HTTP and Search application boundaries.
- `page` uses the existing public bounded page contract; Storefront accepts only positive decimal page values.
- Empty/whitespace query returns `queryState=empty`, zero total and no fabricated catalog results.
- Non-empty no-match returns `queryState=no_results` and preserves the user query for recovery UI.
- Out-of-range result pages return 404; invalid query shape/length returns 400 at the API and 404 at the public Storefront query boundary.

## Persian normalization

The active version is `fa-search-v1`, matching the approved Search contract: NFC, Arabic ي→ی and ك→ک, Persian/Arabic digits→ASCII, ASCII lowercasing, whitespace collapse and ZWNJ-preserving primary form plus whitespace-equivalent alternate form. Unsafe controls/bidi injection are rejected.

Migration `0006_public_search.js` changes only the active generation's normalization-version label from the historical `fa-retrieval-v1` to `fa-search-v1`. The normalizer implementation itself already matched this algorithm before Phase 07, so no document transformation or speculative rebuild is introduced by this migration.

## Retrieval and ranking

The supported retrieval order is deterministic:

1. exact normalized title;
2. normalized title prefix;
3. `simple` tsvector match ranked by `ts_rank_cd`;
4. Product ID tie-break.

This ranking is retrieval relevance only. It has no Bestseller/New/Featured/medical/merchandising meaning. No unmeasured typo-tolerance promise is made and no trigram similarity threshold is activated without a relevance corpus.

Current projection terms cover the Product title, active Brand name, active Category names and enabled SKU codes from the implemented simple-SKU slice. Alias vocabularies, attribute-display-label retrieval, advanced option labels and suggestion-specific dictionaries remain outside this supported subset until their executable source contracts are implemented.

## Storefront UX and SEO

The Shell now contains one native GET Search form with a labelled search input, 200-character browser limit and server route `/search`. There is no client-only Search state, debounce dependency or autocomplete request.

Search results reuse the canonical Phase 06D ProductCard and exact IRR→Toman presentation boundary. Results, empty state, no-results state and previous/next pagination are server-rendered. User query text is preserved; no frontend ranking, filtering or commercial calculations occur.

All Search result URLs are `noindex,follow`. Phase 07 does not invent Search canonicals, query landing pages or sitemap entries. API/render dependency failure continues through the bounded Storefront gateway as a no-store 503 with `noindex,nofollow`.

## Explicit exclusions

- autocomplete/typeahead and query suggestions;
- typo correction or fuzzy relevance claims;
- facets, filters and price/newest sorting;
- content/article Search;
- Search analytics/query logging or personalization;
- curated/paid ranking, sponsored placement or merchandising semantics;
- external Search cluster or Redis cache;
- indexable Search landing pages;
- Cart, Checkout, final consumer payable and purchase actions.

## Architecture consequences

The implementation remains inside the existing modular monolith. PostgreSQL Search projection is a derived retrieval structure; Catalog/Pricing/Inventory/SEO remain authoritative. Publication and relevant catalog changes continue to update the active Search projection synchronously in the owning transaction. Search results are hydrated through the existing Storefront workflow and ProductCard DTO path, avoiding per-card browser requests and duplicated pricing logic.

No dependency or workspace was added. The canonical OpenAPI and generated TypeScript client were extended with the public Search operation and SearchPage schema. Existing PLP/PDP/Home behavior and completed Phase 06 surfaces remain separate owners.

## Validation summary

- canonical contract generation matches source;
- API lint/typecheck and 8 unit tests pass;
- Storefront lint/typecheck and 35 Node tests pass;
- PostgreSQL/S3 integration suite: 7/7 pass after migration 0006;
- Storefront production build passes with the dynamic `/search` route;
- Chrome 153 Search browser suite passes at 320/390/768/1024/1280 plus 320px/200% text reflow;
- query validation, Search states, Toman ProductCards, pagination, noindex and 503 behavior are covered;
- no new package dependency is introduced.

See [Phase 07 validation](../testing/phase-07-validation.md) for reproducible commands and remaining limits.
