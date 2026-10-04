# Storefront Cart Visual Redesign V2

Date: 2026-10-04

Status: **Implemented for SF-BL-020**.

## Scope

Cart V2 refines the Storefront Cart presentation around product identity, quantity manipulation, item-level issues and order summary while preserving Cart API/versioning, optimistic recovery, inventory/pricing validation and analytics behavior.

## Changes

- Product image, title and item issue now form one compact identity block.
- Quantity controls use shared Lucide icons while keeping explicit accessible labels and the existing authoritative Cart mutation flow.
- Item subtotal and remove action are visually grouped with quantity controls.
- Technical `SKU` wording was removed from the customer-facing unavailable issue label.
- Desktop uses a product-list + sticky summary composition; mobile collapses each line into a compact identity/action layout.
- Order summary now separates item count, subtotal, shipping guidance and primary Checkout action.
- Shipping copy is deliberately non-authoritative until the Checkout shipping stage resolves actual options/cost.
- Cart-specific styling is loaded after legacy integration layers so Cart V2 owns its page composition.

## Preserved contracts

- Cart version/If-Match behavior, lost-mutation reconciliation and server-authoritative state are unchanged.
- Quantity limits, item removal semantics and analytics events are unchanged.
- Product images come only from the existing authoritative Cart view.
- No shipping amount, ETA, discount or inventory fact is fabricated.

## Validation

- Storefront lint: PASS.
- Storefront typecheck: PASS.
- Storefront tests: **67/67 PASS**, including Cart state/reconciliation, shared quantity and PurchaseProgress regressions.

## Next slice

SF-BL-021 — Checkout compact UX redesign V2.
