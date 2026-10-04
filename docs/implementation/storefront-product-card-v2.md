# Storefront ProductCard V2

Date: 2026-10-04

Status: **Implemented for SF-BL-015**.

## Scope

ProductCard V2 rebuilds the Storefront product-card presentation on top of the Visual Foundation V2 while preserving Catalog, Pricing, Inventory, Promotion, Cart and analytics contracts.

## UX / visual changes

- Stronger image → identity → price → action hierarchy.
- Fixed two-line Persian title rhythm for stable grids.
- Brand metadata is quieter than the product title.
- Price area has stable geometry for priced, promotional and unavailable states.
- DaroTime remains an image-level promotion treatment and does not invent discount semantics.
- Unavailable/unknown inventory remains an image overlay and never masquerades as an available state.
- Add-to-cart and shared quantity stepper use a compact Storefront V2 treatment without duplicating Cart state.
- Mobile remains two-column where practical and falls back to one column at the narrowest supported width.
- Product media `sizes` now align with the V2 90rem container/grid breakpoints.

## Styling ownership

ProductCard-specific rules now live in `product-discovery/product-card.css`. Superseded card overrides were removed from `storefront-theme.css` and `storefront-polish.css`, and the canonical ProductCard stylesheet is loaded after those legacy integration layers so page-wide polish cannot silently override card semantics.

## Preserved contracts

- Comparison price remains hidden on ProductCard.
- Pricing remains exact IRR internally and Toman at the presentation boundary.
- Canonical product destination and analytics attributes are unchanged.
- Cart eligibility and quantity state remain server/shared-state authoritative.
- No ranking, popularity, medical, trust or merchandising claim is introduced.

## Validation

- Prettier: PASS.
- Storefront lint: PASS.
- Storefront typecheck: PASS.
- Storefront tests: **67/67 PASS**.
- Next.js production build compilation, TypeScript and static page generation: PASS; Windows standalone packaging then hit the same environment-level `EPERM` symlink restriction already recorded for the V2 foundation slice.
- Product-discovery regression coverage continues to pass for media fallback, comparison-price hiding, DaroTime, inventory overlays, Cart action and malformed-contract diagnostics.

## Next slice

SF-BL-016 — Header and Search shell V2.
