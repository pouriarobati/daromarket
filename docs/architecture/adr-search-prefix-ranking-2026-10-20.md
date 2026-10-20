# ADR — Persian token-prefix discovery and stock-aware search ranking

Date: 2026-10-20
Status: Implemented in feature branch; awaiting final merge validation.

## Decision

- Persisted projection stays `fa-search-v1` (no data rewrite or reindex).
- Query-time relevance advances to `fa-relevance-v3`.
- Default Search ordering, applied **before** pagination: exact complete normalized title (class 0), complete-title prefix (1), full-text whole-token match (2), indexed interior/final-token prefix (3), guarded typo/fuzzy match (4).
- **Within each relevance class:** products with authoritative sellable inventory first; next relevance score descending, then immutable product ID for deterministic ties.
- User-selected price, newest and best-selling sorts preserve their existing independent semantics.
- The query's **last token** may be an indexed prefix from two Unicode letters/digits. Earlier tokens must match whole lexemes. Up to six safe words, each length 2–40; a single character, tsquery syntax, punctuation/operator expressions and excessively broad inputs do not enable prefix matching. Product Search and Product Suggestions share the policy.
- Continue honoring existing active/visibility/route, brand/category/price/stock filter, permissions, pagination and SEO behavior.

## Why

Before this change, the query «اه» produced no results even though the local product projection contained titles with «آهن». The query «اهن» worked because it matched a complete token. Full-text token-prefix matching fixes incomplete interior words without enabling unstable trigram typo tolerance for two-letter queries.

## Evidence

- Local development data: 1,765 indexed product documents, 26 matching the `اه:*` lexeme-prefix query, 23 matching complete token `اهن`.
- Indexed query uses the existing `search_document_fa_folded_vector_idx` PostgreSQL GIN index from migration 0075. Direct local `EXPLAIN (ANALYZE, BUFFERS)` for the prefix predicate showed a Bitmap Index Scan and about 0.242 ms execution time on the local dataset. This **does not** prove full API p95 or production-size performance.
- Dedicated isolated-PostgreSQL integration assertions cover interior two-character token prefix, suggestion results, exact-title priority and in-stock priority within the same prefix class.

## Trade-offs and follow-ups

- Two-character prefixes can expand candidate sets. Monitor p95 Search API latency, candidate counts and empty-result/zero-click rates on staging; benchmark against production-sized data before broad rollout.
- The same relevance-class availability priority intentionally does **not** force lower-relevance available products ahead of stronger textual matches.
- Desktop retains manual Load More; on mobile the Previous/Next links disappear after JavaScript enhancement with IntersectionObserver support but remain in SSR/no-JS markup and reappear for recoverable load failures. Browser History, canonical and deterministic page URLs are preserved.
- Visual QA still required for 320/360/390/430 px screens and desktop before Production promotion.
