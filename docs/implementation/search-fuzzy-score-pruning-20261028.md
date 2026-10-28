# Search fuzzy scoring: candidate pruning (2026-10-28)

## Context and observed bottleneck

The public search query computed both `word_similarity` and whole-string `similarity` for **all** indexed product documents in two materialized CTEs before filtering by exact title, prefix, lexemes, or fuzzy thresholds. A local test lab with 3,201 active products and 2,844 visible search documents recorded search Exact p95 of 232.51 ms and Typo p95 of 253.18 ms; short-prefix p95 was 8.91 ms. The observed SQL EXPLAIN for the expensive query reported 183.48 ms execution. These values are not Production SLO measurements.

## Change

Split the existing `candidates` CTE into `word_candidates` (only word-similarity scores) and `candidates` (whole-string similarity scores only when a word score passes the existing threshold **or** one of the existing exact/prefix/full-lexeme/token-prefix predicates matches). This is a semantics-preserving superset filter: every row that would pass the final `basePredicate` survives candidate pruning. The same two original scores and ranking expressions are still applied for surviving rows, preserving exact-match priority, availability order, facet counts, price filters and pagination. Short prefix behavior is unchanged.

## Evidence and limitations

- Existing 183 API unit tests: PASS.
- Search autocomplete integration (which exercises fuzzy normalization and ranking): PASS.
- Read-only, test-database result comparison across 11 scenarios: identical IDs/order, totals, facets, filters and error behavior.
- Controlled serial interleaving (16 samples per version, 5 warmup rounds per version) with identical test data:
  - exact long title median 186.39 → 145.57 ms, p95 199.69 → 151.27 ms.
  - typo query median 148.73 → 122.23 ms, p95 152.82 → 132.83 ms.
- Fuzzy Persian samples in the synthetic test dataset yielded zero results, so they verify contract equivalence and query cost but **not** Production relevance quality. The exact title sample yielded one result.
- No new index, migration, API contract, search threshold or Search UI change.

## Follow-up

Repeat on representative production-scale **staging** data with realistic query mix and concurrency; inspect EXPLAIN/BUFFERS and tune further only where measured. Compare CodSpeed end-to-end SQL benchmarks using the same dataset; CodSpeed microbenchmarks of normalization are not a substitute for SQL latency.
