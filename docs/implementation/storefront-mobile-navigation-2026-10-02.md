# Storefront Mobile Navigation Decision — 2026-10-02

## Previous decision

The first Storefront parity pass introduced a persistent mobile Bottom Navigation with Home, Search, Cart and Account actions.

## Reason for change

Live mobile review showed that the Bottom Navigation duplicated capabilities already present in the sticky mobile header:

- Search is always visible in the header.
- Cart and Account are already exposed as 44px header actions.
- Home remains available through the Daromarket brand mark.
- The persistent bar consumed valuable vertical space on PLP, PDP, Cart and Checkout and made the Storefront feel more like a native-app shell than a focused commerce website.

There is currently no analytics evidence that persistent global Bottom Navigation is necessary.

## New decision

- Remove the persistent mobile Bottom Navigation.
- Keep the sticky Header as the global mobile navigation surface.
- Keep Footer navigation as a non-persistent fallback; on mobile it uses a 2x2 grid with 44px minimum touch targets.
- Use the freed bottom viewport only for contextual actions where the user benefit is clear.
- On an eligible PDP, render a mobile-only sticky purchase bar with current payable price and Add-to-Cart.
- Do not render the sticky purchase bar for unavailable, unpriced or otherwise cart-ineligible products.
- Desktop PDP remains unchanged by the mobile sticky purchase surface.

## Trade-offs

- Home/Search/Cart/Account are no longer all persistently visible at the bottom of every mobile screen.
- In exchange, content receives more viewport space and Checkout/Cart are less visually obstructed.
- PDP gets a stronger conversion affordance because the bottom area is used for the page's primary contextual action instead of duplicate global navigation.
- Footer navigation remains available at the end of the page for recovery/discovery.

## Validation

- Storefront unit tests: 59/59 PASS.
- Storefront typecheck: PASS.
- Storefront lint: PASS.
- 390px browser QA: no horizontal overflow.
- Mobile Footer links: 175x44px each in the tested 390px viewport.
- Mobile PDP sticky purchase bar: 390x66px; CTA 164x44px.
- Sticky purchase bar is absent for the tested unavailable Rejuva Dermex product.
- Sticky purchase bar is CSS-hidden on desktop.
