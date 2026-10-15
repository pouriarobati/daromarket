# Flat Mobile Bottom Navigation — 2026-10-15

Status: **Implemented and automated-test verified locally; final owner visual signoff pending.**

## Decision lineage

Previous choice: raised central brand logo with semicircular SVG notch, specified by October 11 design council, CSS Mobile Nav V3, and `scripts/foundation/e2e.mjs` tests.

Latest owner decision (recorded in `docs/product/checkout-admin-mobile-security-fixes-2026-10-15.md`, commit `785abce`): **flat** RTL five-destination mobile bar, with **no raised notch**. Preserve approved home logo and navigation destinations/order.

## Implementation

- Removed notch SVG, rise geometry and outdated second wave of V3 CSS overrides. One compact, opaque surface with an upper border; no center protrusion.
- RTL ordering remains `categories → cart → Daromarket home → blog → account`, with the same `href` values, active page semantics, approved brand mark, and cart count badge.
- Minimum 44px hit areas, flat active-state background and focus outline.
- Reduced opaque fixed bar height to `4.75rem + safe-area inset`; reserved `5.75rem + safe-area inset` at the bottom of Storefront. Safe-area padding remains device-aware.
- No feature-flag, pricing, cart, domain, backend, database, payments, or Production changes.

## Test evidence

- Storefront unit tests: **125/125 PASS** after updating the previously notch-dependent assertions to require the _absence_ of the SVG.
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`: **PASS**.
- Chrome E2E: **PASS**. Mobile nav assertions at **320, 375, 390 and 430px** validate all five hit targets ≥44px, fully visible, RTL ordering, centered home logo within (not above) bar, opacity, no horizontal overflow, bottom attachment and no collision with PDP purchase action.
- A local authenticated PDP screenshot from Chrome is retained **outside the Worktree** at `D:\daromarket-audit-reports\2026-10-15\storefront-flat-nav\pdp-mobile-390.png`.

## Residual checks and trade-offs

- Sticky checkout/cart actions have existing clearances greater than this new bar's height. Their end-to-end cross-device visual review and validation of safe-area insets on physical notched devices are **still outstanding**; the Chrome emulator test uses standard zero-inset desktop browser viewport.
- Compared to the raised logo layout, home branding receives less visual weight but the bar is more compact, predictable and leaves less dead space for content.
- Do not treat this as approval for the separate mobile sticky basket-summary feature DM-FIX-07, or Admin Golden Baseline signoff DM-FIX-02.
