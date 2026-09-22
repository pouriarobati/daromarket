# Phase 06G — Homepage

Date: 2026-09-22. Baseline: `0fa31c9` (Phase 06F complete). Branch: `phase/06g-homepage`.

## Status

**PASS for the supported Homepage category-discovery subset.** The executable public API currently exposes `storefront.navigation` but not `storefront.home`, curated Product collections, campaign composition, need landings or governed content aggregates. Phase 06G therefore improves the real Home composition without manufacturing missing data or business semantics.

## Delivered composition

- The Home retains one real text H1: `دارومارکت`.
- Active navigation categories are rendered as the discovery module.
- Every Category returned by `storefront.navigation.categories` is preserved in API order.
- Category labels and paths are consumed directly; the Storefront does not sort, filter, slice, infer hierarchy or construct slugs.
- The category module has a visible H2, a named navigation landmark and ordinary crawlable anchors.
- A successful zero-category response renders a distinct empty state and no dead category navigation.

## Explicit omissions

Search remains absent because there is no executable public Search contract. Campaign/value-proposition copy, Shop-by-need, Product collections, trust/service claims and governed editorial cards are omitted because their authoritative composition/ownership contracts are absent.

No hard-coded Product arrays, fake Bestseller/New ranking, UI-owned merchandising, inferred medical need, unverified pharmacy/license claim, payment promise, carousel or placeholder banner is introduced.

## Responsive / accessibility

Homepage styling reuses Phase 06B tokens and the canonical `.ui-grid`; no new breakpoint or palette is introduced. Browser evidence covers 320/390/768/1024/1280 CSS-pixel widths and follows the existing 1/2/3/4/5-column token contract. All tested Category destinations remain at least 44px and no horizontal overflow occurs.

The 320px / 200% text-spacing check falls back to one column without horizontal overflow. Navigation remains native anchors and works with JavaScript disabled. The shell skip/focus/forced-colors/reduced-motion checks remain green.

## SEO and runtime boundary

The root remains dynamic SSR and consumes only the bounded public navigation DTO. Visible Category links are server HTML. Existing global Home title/robots behavior is preserved.

The architecture assigns canonical/index/editorial metadata ownership to backend SEO. Because no executable Home SEO/composition DTO exists, Phase 06G does **not** invent a Storefront-owned root canonical or marketing metadata. Full Home SEO composition is a tracked capability gap, not silently claimed as complete.

Navigation API failure continues through the existing Storefront production gateway as a no-store/noindex 503 rather than an indexable empty 200.

## Future capability gates

A fuller recovered Homepage requires separately approved executable contracts for any enabled module: Home composition/SEO, Search, campaign validity, need landings, ranked Product collections, trust/service facts and governed content attribution.

There is no approved numbered Phase 07 in the current repository roadmap. After 06G, implementation should pass through a post-06G capability-prioritization gate before selecting Search, Cart/Checkout, full PLP discovery, Home composition, Admin visual work or another capability.

## Verification

See [Phase 06G validation](../testing/phase-06g-validation.md). Acceptance covers Storefront lint/typecheck/tests/build, production Home/Shell browser checks, Product Discovery regression, workspace boundaries, dependency audit, the Phase 06G offline validator and `git diff --check`.
