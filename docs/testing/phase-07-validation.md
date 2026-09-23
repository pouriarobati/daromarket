# Phase 07 validation

Date: 2026-09-23.

Scope: supported public Product Search only. This record does not claim autocomplete, fuzzy Search quality, facets/sort, content Search, indexed Search landing pages, Cart/Checkout or production deployment.

## Environment

- repository baseline: `9ace7c8` (completed Phase 06G);
- branch: `phase/07-search`;
- Node: repository-pinned 24.21.0;
- pnpm: 12.3.4;
- PostgreSQL: 18.6 dev/test containers;
- browser evidence: installed Chrome 153.0.8010.48 through Playwright channel mode.

The locally pinned Playwright Chromium/headless-shell remains unavailable in this environment; browser evidence therefore uses the installed Chrome channel and does not claim the pinned-browser gate.

## Contract and unit gates

Executed from the repository root with the pinned runtime:

```text
pnpm contracts:check
pnpm --filter @daromarket/api lint
pnpm --filter @daromarket/api typecheck
pnpm --filter @daromarket/api test
pnpm --filter @daromarket/storefront lint
pnpm --filter @daromarket/storefront typecheck
pnpm --filter @daromarket/storefront test
```

Result: PASS. Contract generation matches source; API 8/8 tests pass; Storefront 35/35 tests pass. Search component tests cover results, empty query, no-results, query-preserving pagination, canonical ProductCard/Toman reuse and omission of unsupported controls.

## Database and integration gates

Executed with the existing guarded local infrastructure:

```text
pnpm infra:status
pnpm db:migrate
pnpm db:status
pnpm test:integration
```

Result: PASS. Development and test PostgreSQL plus S3 were healthy. Migration 0006 applied successfully and both databases reported the expected PostgreSQL/pg_trgm/pg-boss technical state.

Integration result: 7/7 tests pass, including the real staff → catalog → media → publication → public Storefront flow. The Product Search case verifies Arabic/Persian character normalization, exact/prefix retrieval, current hydrated price, empty/no-results states, out-of-range page 404 and oversized query rejection. Prefix matching uses an escaped `LIKE` predicate compatible with the existing `search_title` GIN trigram index; an `EXPLAIN (FORMAT JSON)` integration assertion with sequential scan disabled verifies that PostgreSQL can select `search_title` for the prefix predicate. The local fixture is intentionally small, so this proves index usability rather than claiming a production cost-plan or SLO.

Observed unchanged owner-flow evidence in this run included upload finalize about 924.4 ms, publish about 88.7 ms / 45 SQL statements, PDP 20-read P95 about 39.9 ms, and PLP 20-read P95 about 84.4 ms. These measurements are local evidence, not production SLOs.

## Production build and browser gates

Executed:

```text
pnpm --filter @daromarket/storefront build
node scripts/foundation/test-storefront-search.mjs --channel=chrome
```

Result: PASS. Next.js 16.3.5 production build includes dynamic `/search`. The dedicated browser suite passes on Chrome 153.0.8010.48 at 320, 390, 768, 1024 and 1280 px plus 320 px with 200% root text sizing/text-spacing stress.
Browser assertions include:

- one Search H1 and explicit empty/no-results states;
- labelled native GET Search form, `maxlength=200` and query preservation;
- SSR ProductCards, Toman display and no public IRR presentation;
- previous/next query-preserving pagination;
- `noindex,follow` on ordinary Search pages;
- invalid page, repeated query key, unknown query key and >200-code-point query rejected at the Storefront boundary;
- dependency outage represented by gateway 503 with `noindex`;
- no horizontal overflow and minimum 44 px interactive targets at all tested widths.

Evidence is written under ignored `test-results/phase-07-search`. Screenshots are review candidates, not approved visual baselines.

## Known limits

- Relevance quality is not claimed beyond deterministic exact-title/prefix/tsvector ordering. Prefix retrieval is index-compatible, but representative production cardinality/traffic measurements are still required before claiming planner choice, latency SLOs, typo tolerance or weighted trigram behavior.
- Current supported projection terms are title, active Brand/Category names and enabled SKU codes. Alias dictionaries, attribute display labels and advanced option labels remain a later Search-contract expansion.
- Facets/filter application, sort controls and content Search are not implemented.
- Search URLs are intentionally not indexable and are not included in sitemaps.
- Manual assistive-technology testing, physical-device testing, cross-engine browser coverage, 400% zoom and human visual baseline approval remain outside automated evidence.
- No production deployment, production traffic, real user query telemetry or Search conversion analytics were executed.

Offline scope/preservation validation is provided by `python scripts/validate-phase07.py`.
