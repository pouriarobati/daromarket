# Phase 06E — Production PLP

Date: 2026-09-20. Baseline: `1c7f93e` (Phase 06D complete). Branch: `phase/06e-plp`.

## Status

**PASS for the authorized supported PLP subset.** The current public Category route now has a production page hierarchy around the canonical Phase 06D ProductCard: breadcrumb, Category H1, localized authoritative result count, responsive grid, explicit successful-empty state, and crawlable previous/next pagination with current-page context.

This phase does **not** activate Filter, Sort, FilterDrawer, chips, facet links, category editorial copy, Search, Cart or Account. The current public Category endpoint accepts only `page` and `pageSize`; returned facet-shaped data is not evidence that predicates can be applied. Dead controls and client-only filtering are therefore excluded.

## Runtime changes

- `CategoryContent` owns the page-level PLP composition while ProductCard remains the reusable item primitive.
- Result count uses `pageInfo.total`, never `items.length`.
- Count and pagination numbers are presented with Persian locale formatting without changing source values.
- A successful zero-result unfiltered Category renders a named empty state and no product grid.
- Pagination exists only when `pageCount > 1`; page 1 uses the canonical category path and later pages use the existing `?page=N` contract.
- The current page is exposed with `aria-current="page"`; previous/next remain ordinary server-rendered anchors.

## Query and routing ownership

The catch-all route still rejects unknown query keys and array-valued inputs. Phase 06E additionally makes supported keys route-specific after authoritative route resolution:

- Category accepts `page`; `selectedSkuId` on a Category is a 404.
- Product accepts `selectedSkuId`; `page` on a Product is a 404.
- Invalid Category page syntax remains a 404 before the Category request.
- The backend remains the owner of route identity, redirects, page bounds, Category publication and canonical/index policy.

No Storefront-generated slug, ordering, total, pageCount or canonical value was introduced.

## Design / responsive / accessibility

PLP styling is app-local and reuses Phase 06B semantic tokens only. No palette fork, dependency, new breakpoint or client boundary was added. The Product grid retains the 06D 1/2/3/4/5-column contract and existing intrinsic reduction behavior.

Pagination controls retain at least the canonical 44px target size. Browser evidence covers 320, 390, 768, 1024 and 1280 CSS-pixel PLP viewports with no horizontal overflow. Existing Product Discovery evidence continues to cover detailed grid/image behavior and 200% text reflow.

The page has one H1. The empty state has a subordinate H2, and pagination is a named navigation landmark. No live-region behavior is added because the supported subset has no in-page filter/sort mutation; every result change is a full server navigation.

## SEO and data integrity

Critical Category identity, count, Product links/facts and pagination remain in server HTML. Page 2 keeps its backend-provided distinct canonical. Out-of-range/invalid query behavior remains 404; authoritative API outage remains the existing no-store 503.

The current API order is preserved exactly. Zero-stock Products remain discoverable. No local sorting, filtering, discount interpretation, merchandising rank, stale cache or per-card request is introduced.

## Explicit exclusions / future gates

Full facets and sorting require a separately approved API/query/SEO contract with allowlisted parameters, normalization, authoritative counts and indexability policy. Category editorial body requires an owned content field. Search remains a separate capability. None is simulated in this phase.

Manual screen-reader walkthrough, physical-device review, cross-engine browser approval, 400% zoom review and human visual-baseline approval remain explicit limits.

## Verification

See [Phase 06E validation](../testing/phase-06e-validation.md). Targeted Storefront lint, typecheck, 23 Node tests, production build, extended production shell/PLP browser checks, Product Discovery regression, workspace boundaries, dependency audit and the Phase 06E offline validator are the acceptance set. The repository-wide historical formatting debt and locally unavailable Playwright-pinned browser are recorded separately and are not hidden as PASS results.
