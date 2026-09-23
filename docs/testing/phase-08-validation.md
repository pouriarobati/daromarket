# Phase 08 Validation

Status: **PASS for the supported server-side price-sorting subset.**

Baseline for the Phase 08 change validator: `a5d5a41`, which already contains the carried-forward Phase 06F/06G review fixes on top of the finalized Phase 07 Search baseline.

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

Result: PASS. Contract generation matches source. API tests: **8/8**. Storefront tests: **37/37**. Route type generation also passes.

Dedicated Storefront cases verify Category/Search sort controls, active-state semantics, page reset on sort selection, and sort-preserving previous/next links.

## Real integration

Executed:

```text
pnpm infra:status
pnpm test:integration
```

PostgreSQL development/test and Garage S3 were healthy. Result: **7/7 PASS**.

The Product slice integration creates controlled published Products with distinct current prices. It verifies:

- Category `priceAsc` returns the lowest current enabled-SKU selling price first;
- Category `priceDesc` returns the highest first;
- Search applies the same two sorts before page limiting;
- Category sort responses become non-indexable and expose deterministic canonical state;
- invalid sort values return 400 at the API contract boundary.

Observed unchanged local evidence in this run: upload finalize about 874.2 ms, publish about 87.4 ms / 45 SQL statements, PDP 20-read P95 about 32.5 ms, and default PLP 20-read P95 about 36.2 ms. These are local smoke measurements, not production SLOs.

## Production build and browser

Executed:

```text
pnpm --filter @daromarket/storefront build
node scripts/foundation/test-storefront-shell.mjs --channel=chrome
node scripts/foundation/test-storefront-search.mjs --channel=chrome
node scripts/foundation/test-storefront-product-discovery.mjs --channel=chrome
```

Result: PASS on installed Chrome **153.0.8010.48**.

The Shell/PLP harness verifies Category price-sort URL state, page preservation, Product-route rejection of sort, `noindex` metadata and deterministic sort canonicals. The Search harness verifies active price-sort state, query-preserving pagination, invalid sort 404 at the Storefront boundary and responsive targets.

Product Discovery regression remains green across nine viewports with minimum text contrast 7.58:1. Sort controls use existing tokens and native anchors; no local breakpoint or palette fork is introduced.

## Preservation / offline gate

Reproduce with:

```text
node scripts/foundation/boundaries.mjs
pnpm audit
python scripts/validate-phase08.py
git diff --check
```

The validator freezes dependencies, migrations, Admin, PDP/Home/Shell and existing ProductCard money/media logic. It requires exact API sort enums, owner-price SQL, stable null/tie behavior, Storefront query ownership, SEO guards, integration assertions and browser evidence.

## Limits

- Only `priceAsc` and `priceDesc` are activated. Brand/availability/attribute/discount and other facets remain gated.
- The existing Category fallback `updated_at DESC, id DESC` is not labelled or promised as “newest”.
- Search relevance remains the Phase 07 default when price sort is absent; no relevance tuning is introduced.
- Representative production catalog cardinality and traffic are still required before claiming a price-sort latency SLO or planner shape.
- Pinned Playwright Chromium remains unavailable locally through the previously blocked CDN path; targeted browser evidence uses installed Chrome 153.
- Manual screen-reader, physical-device, cross-engine and approved visual-baseline review remain separate limits.
