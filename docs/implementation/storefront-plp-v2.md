# Storefront PLP Composition V2

Date: 2026-10-04

Status: **Implemented for SF-BL-018**.

## Scope

PLP Composition V2 restructures category and brand listing pages around a coherent discovery workspace while preserving listing URLs, SEO semantics, sorting, filtering, progressive loading, analytics and authoritative ProductCard contracts.

## Changes

- Added a clearer page header hierarchy with page type, title and result count.
- Category pages now expose active Brand filters as removable chips.
- Desktop category PLP uses a dedicated filter sidebar and product-results workspace.
- Mobile/tablet category PLP keeps Filter and Sort as compact peer controls above the grid.
- Brand PLP uses the same header/toolbar/grid language without inventing irrelevant filters.
- Filtered zero-result states include a direct recovery action.
- Product grid and progressive pagination remain canonical and URL-backed.
- PLP-specific page composition now loads after legacy integration layers so page ownership is deterministic.

## Preserved contracts

- Existing category/brand canonical paths are unchanged.
- Existing `brandId`, `sort` and `page` URL state is preserved.
- Progressive Load More keeps real `rel=prev/next` links.
- ProductCard, pricing, inventory and Cart semantics are unchanged.
- No new facet or ranking formula is introduced.

## Validation

- Storefront lint: PASS.
- Storefront typecheck: PASS.
- Storefront tests: **67/67 PASS**.
- Existing PLP URL-state, empty-state, Brand facet and progressive-pagination regression coverage remains green.

## Next slice

SF-BL-019 — PDP visual redesign V2.
