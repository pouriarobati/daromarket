# Storefront Styling Architecture Consolidation

Date: 2026-10-04

Status: **Implemented for SF-BL-023**.

## Scope

This slice removes superseded page-specific override layers introduced before Storefront V2 and restores explicit styling ownership.

## Resulting ownership

- `tokens.css` — design tokens and responsive foundation variables.
- `foundations.css` / `primitives.css` — document foundations and reusable UI primitives.
- `shell/shell.css` — Storefront shell/header/footer.
- `cart/cart-action.css` — shared Add-to-Cart and quantity-stepper component.
- `product-discovery/product-card.css` — ProductCard.
- `plp/plp.css` — Category/Brand PLP page composition.
- `pdp/pdp.css` — PDP.
- `home/homepage.css` — Homepage merchandising.
- `cart/cart.css` — Cart/Checkout.
- `storefront-theme.css` — bounded legacy integration for Search and shared shell/footer surfaces that have not yet moved to their later dedicated V2 slices.

## Cleanup

- Removed the superseded `storefront-polish.css` runtime layer.
- Removed Home, PLP, PDP, Cart, Checkout, ProductCard and Cart-action selector ownership from `storefront-theme.css`.
- Moved shared Cart action rules to a dedicated canonical stylesheet.
- Updated the commerce touch-target regression to assert the canonical Cart-action stylesheet rather than legacy override files.
- V2 page/component styles continue to load after the bounded legacy integration layer.

## Validation

- No V2-owned page/component selector remains in `storefront-theme.css`.
- No source/runtime import references `storefront-polish.css`; only stale local Next build cache artifacts may still contain its historical string until the cache is rebuilt.
- Storefront lint: PASS.
- Storefront typecheck: PASS.
- Storefront tests: **67/67 PASS**.

## Next slice

SF-BL-024 — Storefront visual/AX QA matrix.
