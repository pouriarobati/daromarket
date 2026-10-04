# Storefront Checkout Compact UX V2

Date: 2026-10-04

Status: **Implemented for SF-BL-021**.

## Scope

Checkout V2 reduces vertical cost and makes recipient, shipping, review and final-order decisions easier to scan while preserving validation, Cart quote/versioning, shipping-provider boundaries, order idempotency and pricing semantics.

## Changes

- Added explicit step context to recipient and review screens while retaining the shared accessible PurchaseProgress.
- Recipient form now uses a compact two-column workspace on desktop: form sections + a small next-step/order summary panel.
- Contact/address sections include short operational hints without exposing implementation language.
- Mobile collapses cleanly to one column and keeps actions full-width where appropriate.
- Review screen now emphasizes recipient/address summaries, shipping selection and final totals.
- Shipping options use a dedicated full-width selection treatment.
- Order-line tables become stacked labeled rows on narrow screens instead of requiring horizontal scrolling.
- Existing errors/retries remain visible and no user-entered content is added to analytics.

## Preserved contracts

- Native required-field validation and existing Checkout request payloads are unchanged.
- Quote fingerprint, If-Match and idempotency behavior are unchanged.
- Shipping options, costs and ETA remain provider/server authoritative.
- Final totals remain quote-authoritative and no payable amount is invented client-side.
- Order creation and post-order Cart clearing behavior are unchanged.

## Validation

- Storefront lint: PASS.
- Storefront typecheck: PASS.
- Storefront tests: **67/67 PASS**, including PurchaseProgress and commerce regressions.

## Next slices

SF-BL-022 — Storefront micro-interactions and feedback system, followed by SF-BL-023 styling architecture consolidation.
