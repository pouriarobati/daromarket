# Phase 06E validation

Date: 2026-09-20. Baseline: `1c7f93e`. Branch: `phase/06e-plp`.

## Result

**PASS for the supported PLP subset.** This acceptance covers the current server-rendered Category experience only. Filters, sorting, facet application, editorial Category copy and public Search remain gated because the current request contract does not support them.

## Reproduction

```text
pnpm --filter @daromarket/storefront lint
pnpm --filter @daromarket/storefront typecheck
pnpm --filter @daromarket/storefront test
pnpm --filter @daromarket/storefront build
node scripts/foundation/test-storefront-shell.mjs --channel=chrome
node scripts/foundation/test-storefront-product-discovery.mjs --channel=chrome
node scripts/foundation/boundaries.mjs
pnpm audit
python scripts/validate-phase06e.py
git diff --check
```

Scoped Prettier is run only on 06E-changed source/tests/tooling/docs. Browser evidence is ignored under `test-results/phase-06e`.

## Automated evidence

- Storefront lint: PASS.
- Storefront typecheck / generated route types: PASS.
- Storefront Node tests: **23 PASS**, including three new PLP cases.
- Storefront production build: PASS on Next.js 16.3.5.
- Production shell + PLP browser harness: PASS on Chrome 153.0.8010.48; existing 13 shell viewports plus PLP checks at 320/390/768/1024/1280.
- Phase 06D Product Discovery browser regression: PASS, nine viewports, minimum rendered ProductCard text contrast 7.58:1.
- Pre-06E integration baseline: **7 PASS** against PostgreSQL 18/S3/Sharp/worker/current commerce behavior; no backend code changed in 06E.
- Dependency audit: no known vulnerabilities.
- Workspace/import/environment boundaries: PASS.

The PLP browser harness records page 1/2 count/pagination, distinct canonical URLs, successful empty state, 44px pagination targets, no horizontal overflow, invalid/out-of-range query 404 behavior, alias redirect and authoritative outage 503 behavior.

## Contract / scope checks

The Category response remains the sole source of items, total, page/pageCount, Product ordering and SEO data. No per-card request, frontend sorting/filtering or fabricated count exists.

Route query ownership is now explicit: Category rejects `selectedSkuId`; Product rejects `page`. Unknown keys and arrays remain rejected. No API, database, Admin, migration, package manifest or lockfile change is part of 06E.

## Accessibility / responsive / SEO

One Category H1 remains in the page body. Successful empty state has a subordinate heading. Pagination is a named navigation landmark and current page uses `aria-current="page"`. Native anchors remain functional without a client component.

PLP browser checks find no horizontal overflow at the five targeted widths, and visible pagination links remain at least 44px. Product grid/image/reflow behavior is covered by the unchanged Phase 06D browser suite.

Server HTML retains Category identity/count/cards/pagination. Backend-provided page 2 canonical is preserved. Invalid/out-of-range states remain real 404 and API outage remains no-store/noindex 503 through the existing gateway.

## Environment / repository limits

Repository-wide `pnpm format:check` currently reports 12 pre-existing files. Those files are unchanged from `origin/main` and none is a Phase 06D/06E modification; 06E does not silently reformat migrations or unrelated historical CSS to make the gate green.

The root `pnpm test:e2e` cannot launch locally because the Playwright-pinned Chromium binary is absent. An explicit install attempt was made and the Playwright CDN returned HTTP 403 with a regional availability restriction. Therefore pinned local E2E is **not claimed as PASS**. Targeted production browser checks use installed Chrome and pass. The documented pinned Linux/Docker route remains the reproducible alternative.

Manual screen-reader, physical-device, cross-engine, 400% zoom and human pixel-baseline approval were not performed.
