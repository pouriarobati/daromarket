# Phase 09 Validation

Status: **PASS for the supported Brand archive/listing subset.**

Baseline: `8f7493e` (completed Phase 08).

## Contract and application gates

Executed with pinned Node 24.21.0 / pnpm 12.3.4:

```text
pnpm contracts:check
pnpm --filter @daromarket/api lint
pnpm --filter @daromarket/api typecheck
pnpm --filter @daromarket/api test
pnpm --filter @daromarket/storefront lint
pnpm --filter @daromarket/storefront typecheck
pnpm --filter @daromarket/storefront test
```

Result: PASS. API tests: **8/8**. Storefront tests: **40/40**, including three Brand PLP render/state tests.

Generated route/schema/client files are derived from the minimal OpenAPI Brand endpoint and BrandPage additions; broad OpenAPI formatting drift was removed before closure.

## Real integration

Executed:

```text
pnpm infra:status
pnpm test:integration
```

PostgreSQL development/test and Garage S3 were healthy. Result: **7/7 PASS**.

The Product slice fixture verifies a real active Brand route with 24 published Products. Checks include authoritative Brand identity, 24-item/24-total response, route canonical, bounded SQL count relative to the established PLP read, `priceAsc`, `priceDesc`, sorted-variant noindex/canonical behavior and invalid sort 400.

Latest local smoke evidence from this run: upload finalize about 1146.7 ms, publish about 63.1 ms / 45 SQL statements, PDP 20-read P95 about 28.4 ms, and default Category PLP 20-read P95 about 42.5 ms. These are local evidence, not production SLOs.

## Production build and browser

Executed:

```text
pnpm --filter @daromarket/storefront build
node scripts/foundation/test-storefront-shell.mjs --channel=chrome
node scripts/foundation/test-storefront-search.mjs --channel=chrome
node scripts/foundation/test-storefront-product-discovery.mjs --channel=chrome
```

Result: PASS on installed Chrome **153.0.8010.48**.

The production Shell harness now resolves `/brand/` through the real catch-all page path and verifies Brand H1/count, ProductCards, pagination/canonical, price-sort URL state, sorted-variant `noindex`, previous/next state preservation and invalid sort handling. Existing Home/Category/PDP/technical/404 checks remain green.

Search browser checks pass at five widths, and Product Discovery regression remains green across nine viewports with minimum text contrast 7.58:1.

## Preservation / offline gate

Reproduce with:

```text
node scripts/foundation/boundaries.mjs
pnpm audit
python scripts/validate-phase09.py
git diff --check
```

The Phase 09 validator freezes dependencies, migrations, Admin, Search retrieval, ProductCard commercial presentation, PDP/Home and Phase 08 sort semantics while requiring the Brand endpoint/schema, owner query, Storefront route dispatch, Brand rendering and runtime evidence.

## Limits

- Brand facets/filter controls remain inactive; `facets: []` does not authorize filter UI.
- Brand logo/editorial content is not present in the executable BrandPage contract and is not fabricated.
- Representative production catalog cardinality and traffic are still required before claiming Brand archive latency SLOs.
- Pinned Playwright Chromium remains unavailable through the previously blocked local CDN path; browser evidence uses installed Chrome 153.
- Manual screen-reader, physical-device, cross-engine and approved visual-baseline review remain separate limits.
