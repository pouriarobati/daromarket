# Storefront PDP Visual Redesign V2

Date: 2026-10-04

Status: **Implemented for SF-BL-019**.

## Scope

PDP V2 restructures the product-detail page around gallery, identity, price/inventory, purchase action and governed content while preserving Product, SKU, Pricing, Promotion, Inventory, Cart, SEO and analytics contracts.

## Changes

- Main media now occupies the primary gallery surface while additional media is presented as compact secondary thumbnails rather than repeating full-size images vertically.
- Product identity, Brand and short description are visually separated from the purchase decision surface.
- Price and inventory are grouped into one commerce panel with availability-specific treatment.
- DaroTime price remains authoritative promotion output; base and comparison values remain secondary and are never used to invent a discount claim.
- Cart action and unavailable/error messaging now live in the same purchase panel.
- Added neutral delivery guidance tied to the existing Checkout shipping/review stages; no ETA or shipping price is fabricated.
- Governed product body content is visually demoted below the primary purchase decision.
- Mobile retains the contextual sticky purchase action; no global bottom navigation is introduced.
- PDP-specific styling now loads after legacy integration layers so the V2 page owns its visual composition.

## Preserved contracts

- Exact IRR domain/API money and Toman presentation boundary are unchanged.
- Server-owned `cartEligible`, availability and price validation remain authoritative.
- Existing comparison-price truthfulness rule remains unchanged.
- Canonical Product route, structured content and analytics attributes are unchanged.
- No medical/trust claims are introduced.

## Validation

- Storefront lint: PASS.
- Storefront typecheck: PASS.
- Storefront tests: **67/67 PASS**, including all PDP pricing, media, availability, body and Cart eligibility regression tests.

## Next slice

SF-BL-017 — Homepage merchandising presentation V2.
