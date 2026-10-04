# Storefront Homepage Merchandising V2

Date: 2026-10-04

Status: **Implemented for SF-BL-017**.

## Scope

Homepage V2 improves editorial rhythm and visual cohesion while preserving the published Admin Home Template as the sole source of sections and section order.

## Changes

- Strengthened shared section-heading hierarchy and spacing rhythm.
- Mega/banner presentation now follows the V2 surface, radius and motion system.
- Product Collections are framed as intentional merchandising shelves while preserving Admin-provided solid/gradient backgrounds and optional lead media.
- Landing rows use stronger media/text hierarchy with bounded overlays.
- Category and Brand rows use consistent V2 cards and mobile horizontal discovery behavior.
- Mobile Product Collections remain swipeable while keeping canonical ProductCards and Cart state.
- Responsive media size hints now align with the 90rem V2 container.
- Homepage-specific styling is loaded after legacy integration layers so Home owns its composition.

## Preserved contracts

- No section is injected, removed or reordered by Storefront logic.
- Admin-published section type/order remains authoritative.
- Banner/Product/Landing targets are unchanged.
- ProductCard pricing, inventory and Cart semantics are unchanged.
- Existing promotion/collection analytics attributes are preserved.

## Validation

- Storefront lint: PASS.
- Storefront typecheck: PASS.
- Storefront tests: **67/67 PASS**.
- Existing Homepage template-order/no-fallback tests remain green.

## Next slice

SF-BL-020 — Cart visual redesign V2.
