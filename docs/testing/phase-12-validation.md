# Phase 12 Validation

Status: **PASS for the supported single-select Brand facet/filter subset.**

Baseline: `5d8b46f` (completed Phase 11 Technical SEO).

## Static and unit gates

Executed with pinned Node 24.21.0 / pnpm 12.3.4:

```text
pnpm contracts:check
pnpm --filter @daromarket/api lint
pnpm --filter @daromarket/api typecheck
pnpm --filter @daromarket/storefront lint
pnpm --filter @daromarket/storefront typecheck
pnpm --filter @daromarket/storefront test
```

Result: PASS. Generated contracts match source; Storefront tests: **50/50**.

Component coverage verifies Brand facet rendering, selected/current state, clearing, switching Brands, sort/page preservation, filtered zero-state recovery and legacy Category fixture compatibility.

## Real integration

Executed:

```text
pnpm infra:status
pnpm test:integration
```

PostgreSQL development/test and Garage S3 were healthy. Result: **7/7 PASS**.

The controlled Product slice verifies a Category/Search base result set of 24 published Products for the primary Brand and a second active Brand with no matching Products.

Evidence includes:

- Brand facet base count `24` for Category and Search;
- selecting the primary Brand preserves 24 results;
- selecting the empty active Brand returns zero results but retains that Brand with count `0`;
- the non-selected primary Brand keeps count `24`, proving disjunctive count semantics;
- filtered Category becomes non-indexable with deterministic query canonical;
- PLP SQL count remains bounded at 24 statements for 24 Products in the latest run.

Latest local smoke evidence: upload finalize about 1415.4 ms, publish about 68.4 ms / 45 SQL statements, PDP 20-read P95 about 27.7 ms and PLP 20-read P95 about 43.9 ms. These are local smoke measurements, not production SLOs.

## Production build and browser

Executed:

```text
pnpm --filter @daromarket/storefront build
node scripts/foundation/test-storefront-shell.mjs --channel=chrome
node scripts/foundation/test-storefront-search.mjs --channel=chrome
node scripts/foundation/test-storefront-product-discovery.mjs --channel=chrome
```

Result: PASS on installed Chrome **153.0.8010.48** after correcting the test harness to respect collapsed `<details>` accessibility semantics.

Browser evidence verifies Category Brand filter active/clear state, sort/page composition, deterministic canonical + noindex, Product route rejection, Search active/zero-result recovery, invalid Brand rejection, and responsive target/reflow checks.

## Preservation gate

Reproduce with:

```text
node scripts/foundation/boundaries.mjs
pnpm audit
python scripts/validate-phase12.py
git diff --check
```

## Limits

- Brand is single-select only; no multi-select OR contract is implied.
- Availability and attribute facets remain blocked by unresolved semantics/count policy.
- No production-scale facet-count latency SLO or cache strategy is claimed.
- Pinned Playwright Chromium remains unavailable through the previously blocked CDN path; browser evidence uses installed Chrome 153.
