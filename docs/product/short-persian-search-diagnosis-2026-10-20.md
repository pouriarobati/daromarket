# Short Persian Search Query Diagnosis — 2026-10-20

**Scope:** investigation only; no Search matching/ranking change and no live provider/production mutation.

## Confirmed in local code

- \`normalizePersian\` folds Arabic/Persian Yeh and Kaf; \`foldPersianForSearch\` folds آ/أ/إ/ٱ to ا.
- Default search ordering is \`relevance_class ASC, relevance_score DESC, product_id\`.
- Exact **whole normalized product title** is relevance class 0; title-start prefix is class 1; FTS token equality is class 2; guarded trigram is class 3.
- \`typoToleranceProfile\` is disabled for strings with fewer than 5 non-whitespace characters.
- No availability precedence currently exists in the default search ordering; explicit alternative sorts retain their own semantics.

## Read-only local PostgreSQL check

Against the 1,765 visible \`search_document\` rows, after folding آ → ا for the diagnostic checks:

| Check                                   | Count |
| --------------------------------------- | ----: |
| Product titles containing «اه»          |    52 |
| Product titles beginning «اه»           |     0 |
| Full-text matching complete token «اه»  |     0 |
| Full-text matching complete token «اهن» |    23 |

**Finding:** «اه» is a partial prefix of a token such as «اهن», not a whole FTS token or a prefix of the _whole product title_. Short-query typo tolerance is deliberately disabled. Search returns no such matches under the existing query predicate even though matching product documents are present.

## Options for approval

1. **Recommended:** indexed token-prefix matching using a versioned normalized token projection (or bounded expression/index with confirmed \`EXPLAIN\` performance). Activate after 2 Unicode code points for title tokens; bound candidates and maintain deterministic pagination. Ranking: whole-title exact first, then high relevance, grouping availability within approved relevance bands; preserve explicit user sort semantics.
2. PostgreSQL FTS \`:*\` for the final token: potentially simpler, but evaluate token boundaries, query escaping, Persian fold equivalence, multi-term semantics, and index compatibility.
3. Trigram for all 2-character strings: **not recommended** because broad false positives and expensive scans would degrade precision/latency.

## Required acceptance before enabling

- Queries «اه», «اهن», «آهن», «اهن یوروویتال», 1-character and mixed Arabic/Persian variants.
- No unintended cross-token substring matches or false-positive brand/category expansion.
- Exact normalized full-title match sorts above every partial result.
- Other results ordered by relevance, then availability within consistent relevance tiers; deterministic tie-break for pagination.
- Confirm p95 query latency and index plan on representative production-size data; Search Suggestions follow the same normalization and prefix decision.
- Empty/no-result telemetry and noindex/canonical semantics stay intact.

**Status:** awaiting Product acceptance of short-prefix length, ranking bands and tie-breaks.

## Resolution accepted and implemented (2026-10-20)

The user approved **relevance-class-first, availability-within-class** default ranking. The implementation and isolated PostgreSQL integration are recorded in [`adr-search-prefix-ranking-2026-10-20.md`](../architecture/adr-search-prefix-ranking-2026-10-20.md). Product Search and Suggestions now use indexed two-character-and-longer token prefixes, with strict bounded safe-token grammar and unchanged `fa-search-v1` projection. Default ordering advances to `fa-relevance-v3`. Local GIN index `EXPLAIN ANALYZE` for `اه:*` returned 26 rows and about 0.242 ms at the isolated predicate level; this is not a production API latency claim.

Full mobile/desktop visual acceptance and production-sized benchmark remain post-implementation acceptance tasks.
