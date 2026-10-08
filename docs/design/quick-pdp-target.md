# Quick PDP visual target

Status: **Approved visual direction for Quick PDP**

Approval date: 2026-10-07.

The user explicitly approved the supplied Quick PDP concept image as the Visual Reference / Target Design for the mobile Product Quick View. This approval supersedes the previous implementation's presentation for this component only. Current domain, pricing, promotion, inventory, Cart, media, accessibility and security contracts remain authoritative.

## Required visual hierarchy

- QPDP uses self-hosted IRANSansXV at runtime, with Vazirmatn Variable as fallback; type scale, weights and numeral treatment follow the approved Snapp Market-aligned target.
- Persian Product title and supporting summary are right-aligned; centered Product titles are not part of the approved production treatment.
- QPDP typography uses a deliberate weight hierarchy: title/price 700, structured values and commerce actions 600, chips 500, labels/supporting prose 400.
- Persian price numerals use the Storefront body family without Latin-oriented tabular-number shaping or negative numeric tracking.
- Bottom-sheet modal with strong rounded top corners and a dimmed/blurred backdrop.
- Large Product media hero with a neutral canvas.
- Product media is never cropped in Quick PDP: the full authoritative image must remain visible with its intrinsic aspect ratio, even when that leaves whitespace inside the hero.
- Floating Wishlist and Close controls over the hero.
- Image-position dots when multiple authoritative Product media items exist.
- Compact full Product breadcrumb using current canonical routes.
- Strong Product title with an optional concise subtitle.
- Marketing labels rendered as distinct semantic chips.
- Product tags rendered as compact icon chips.
- Product facts rendered as a compact specification grid.
- Benefits rendered in a dedicated low-emphasis trust surface when authoritative data exists.
- DaroTime rendered as a distinct promotion surface only when an authoritative active promotion exists.
- Sticky commerce footer with price above actions.
- Primary Add-to-Cart action on the right and secondary Details action on the left in RTL mobile layout.
- Primary commerce action uses the warm orange visual treatment shown in the approved concept.
- Floating and commerce controls retain at least the existing 44px accessibility target.

## Data and behavior constraints

The visual reference does not authorize fabricated Product claims, labels, benefits, discounts, availability, pricing, urgency or timing. Missing optional data collapses cleanly instead of being invented for visual parity.

Repeated technical short-description lines such as Product form, size, volume, weight, use location, health code and usage gender are suppressed in the Quick PDP subtitle when those concepts already belong to structured facts. The full Product page remains the detailed information destination.

Quick PDP remains a mobile Product-discovery interaction. Desktop Product navigation behavior is unchanged unless separately approved.

## Implementation

Canonical implementation:

- `apps/storefront/src/product-discovery/ProductQuickView.tsx`
- `apps/storefront/src/product-discovery/product-quick-view.css`
- `apps/storefront/test/storefront-mobile-polish.test.ts`

Acceptance includes Storefront typecheck/tests/build, accessibility validation, no horizontal overflow at supported mobile widths, and browser-level verification of the approved CTA hierarchy.
