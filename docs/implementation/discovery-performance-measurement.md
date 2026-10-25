# Discovery Performance Measurement and Search Query Consolidation

Status: **Measurement harness and evidenced local optimization implemented; representative production acceptance remains owner/environment-gated**

## Why this work exists

SF-BL-063 identified a measurement gap rather than a proven production incident. Existing integration tests reported local P95 values and bounded query counts, but they did not provide reproducible p99, pool pressure, plan/buffer summaries, representative-volume classification or a shared-row rate-limit contention probe.

No production SLO, representative catalog size or traffic concurrency has been approved through Q-INF-01, so this implementation does not invent them.

## Reproducible runner

Run:

`pnpm performance:discovery`

The runner builds the real API and invokes the same Catalog/Search application functions used by runtime code against the isolated test database. It records:

- dataset cardinalities;
- p50/p95/p99/max request latency;
- p50/p95/p99/max database query latency;
- SQL statements per request;
- database pool total/idle/waiting pressure;
- bounded `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` summaries for the exact captured SELECTs;
- first/deeper-page Category and Search reads;
- price and best-selling sort paths;
- typo Search;
- a bounded same-subject rate-limit row contention probe.

The report is written under `.local/discovery-performance.json`. SQL parameters, customer values, order identifiers and raw query text are not written to the report.

### Owner-supplied representative criteria

The runner only marks evidence representative when **all** of these are explicitly configured and met:

- `DARO_PERF_MIN_ACTIVE_PRODUCTS`
- `DARO_PERF_MIN_SEARCH_DOCUMENTS`
- `DARO_PERF_MIN_ORDERS_30D`
- `DARO_PERF_MIN_CONCURRENCY`

Sampling can be controlled with:

- `DARO_PERF_SAMPLES`
- `DARO_PERF_WARMUPS`
- `DARO_PERF_CONCURRENCY`

No defaults above are treated as production targets.

### Owner-supplied budgets

Budget evaluation remains `not_configured` unless all are supplied:

- `DARO_PERF_BUDGET_P95_MS`
- `DARO_PERF_BUDGET_P99_MS`
- `DARO_PERF_BUDGET_DB_QUERY_P95_MS`
- `DARO_PERF_BUDGET_MAX_POOL_WAITING`

This prevents a local run from manufacturing a PASS.

## Evidenced bottleneck and optimization

The initial local run showed Category/Brand reads around single/tens of milliseconds while Search was approximately 160ms p95. `EXPLAIN ANALYZE` showed the expensive Search match predicate being repeated across range, stock, Brand facets, Category facets, total and page queries.

The Search implementation now materializes its authoritative match set once per request and derives disjunctive facets, selected total and paged IDs from that bounded CTE. Current effective price, inventory authority, active-route checks, typo relevance and sort semantics remain in the same database transaction.

No Redis, external search engine or stale offer cache was introduced.

## Controlled local evidence

A controlled before/after run swapped only the Search implementation and used the same database without writes between runs.

Dataset:

- 1,957 products / 1,678 active products
- 1,624 SKUs
- 1,540 visible Search documents
- 65 orders and 62 order lines in the 30-day local fixture window
- largest active Category: 25 products
- largest active Brand: 27 products
- 20 measured samples, 3 warmups, concurrency 4

Observed p95:

| Scenario                  |   Before |   After | SQL/request |
| ------------------------- | -------: | ------: | ----------: |
| Exact Search, page 1      | 160.47ms | 36.92ms |      10 → 5 |
| Typo Search, page 1       | 156.91ms | 36.88ms |      10 → 5 |
| Price-ascending Search    | 159.71ms | 37.59ms |      10 → 5 |
| Best-selling Search       | 157.48ms | 36.07ms |      10 → 5 |
| Exact Search, deeper page | 156.63ms | 37.87ms |      10 → 5 |

A later same-subject rate-limit probe at concurrency 4 / 20 samples observed p95 2.88ms, p99 3.10ms, one SQL statement/request and zero pool waiters.

These measurements are **local-lab-only**. They are evidence for the optimization direction, not an approved SLA or production-capacity claim. Compact sanitized evidence is stored in [Discovery Performance Local Evidence](../testing/discovery-performance-local-2026-10-07.json).

## Validation

- API lint/typecheck and 61/61 unit tests PASS.
- Full PostgreSQL integration suite passes 23/23 after Search consolidation.
- Discovery facet integration preserves authoritative counts and selected-facet semantics.
- Search autocomplete integration remains PASS.
- Clean migration/upgrade/replay/runtime-boot validation remains PASS.
- The controlled benchmark shows Category/Brand behavior stable while Search work is materially reduced.

## Remaining production gate

Representative traffic/data thresholds, accepted p95/p99/database/pool budgets, staging request-layer behavior, Iranian network/shared-NAT evidence and final release acceptance still require Q-INF-01/owner evidence. Those cannot be inferred from this local fixture.

## Fuzzy Search query precomputation (2026-10-25)

- For typo-enabled searches (five or more non-space Unicode characters), materialize the active visible product document's Persian-folded title, terms and text vector once, followed by its word/whole similarity scores once. The existing relevance classes, authoritative inventory and price/brand/category facets remain unchanged.
- For shorter queries, preserve the existing expression-index search path instead of materializing all visible documents. This protects two-character interior-token prefix discovery such as `اه` and `ژق`.
- The local measurement harness now includes `search-short-prefix-page-1` as a separate scenario. Search Suggestions retain their previous query.
- Backend validation: 151 unit and 39 PostgreSQL integration tests passed, including the two-character prefix, available-first ranking, Persian equivalence and effective-price filter assertions.
- A near-consecutive local-lab run (20 samples, 3 warmups, concurrency 4) observed Search Exact p95 179.78 ms on main versus 155.65 ms on the feature branch; best-selling 222.36 ms versus 149.37 ms; price ascending 221.86 ms versus 139.57 ms. The fixture changed from 2,372 to 2,380 products and 1,826 to 1,827 visible search documents between runs, so these numbers indicate improvement but are **not a controlled identical-dataset comparison**.
- This optimization still materializes per-document folded/scoring columns for typo-enabled queries. Before claiming Production SLO compliance, benchmark against representative catalog/traffic volume and inspect memory/temporary buffers at higher cardinality. Do not treat these local values as approval of Q-INF-01.
