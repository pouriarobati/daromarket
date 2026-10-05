# SF-BL-039 — Checkout Funnel Analytics

Status: Implemented.

## Goal

Measure Checkout conversion and drop-off from Cart through recipient details, shipping, review, order creation, payment initiation and authoritative payment outcome without retaining user-entered form content.

## Event semantics

The Storefront keeps the existing bounded analytics event family and now emits deterministic Checkout stages:

- `cart_view`: Cart stage; reporting counts distinct sessions.
- `checkout_start`: recipient/details stage.
- `checkout_step: details_completed`: recipient/address submission accepted and a Checkout Attempt exists.
- `checkout_step: shipping_selected`: shipping choice accepted.
- `checkout_step: review_ready`: authoritative quote is ready for final review.
- `checkout_step: order_created`: Order creation succeeded.

Checkout stage events use opaque resource UUIDs only. Names, phones, email, address fields, postal code, search text and arbitrary form values are never copied into analytics properties.

## Semantic dedupe

Migration `0040_checkout_funnel_analytics.js` adds a bounded optional `dedupe_key` to Storefront analytics events and a unique partial index on:

`session_id + event_type + dedupe_key`

Batch/network retry idempotency still uses the event UUID, while semantic Checkout dedupe prevents page reloads/repeated effects from inflating a stage. The Storefront uses deterministic keys for recipient, Checkout Attempt and Order stages.

## Authoritative payment outcome

The browser does not declare a payment successful. The reporting query joins `order_created` analytics sessions to:

- `commerce_order`;
- `payment`;
- `payment_attempt`.

Payment initiation is counted when an authoritative Payment Attempt exists for the created Order. Paid, failed, cancelled and still-open outcomes are derived from Order/Payment state. This remains valid before a live PSP is configured: unavailable provider activity produces zero payment-initiation/outcome counts rather than fabricated data.

## Reporting

A read-only Admin endpoint `admin.reporting.checkoutFunnel` supports 1, 7 and 30 day windows.

The Admin Analytics dashboard shows:

- distinct sessions for Cart, recipient, shipping, review, Order created, payment initiated and paid;
- conversion from the previous stage;
- conversion from Cart;
- drop-off from the previous stage;
- Order/payment outcome counts.

The report intentionally uses distinct sessions, so repeated page views do not inflate stage conversion.

## Privacy

Analytics continues to strip query strings/fragments and reject arbitrary free-text properties. Checkout stage values are a bounded allowlist. The new dedupe key is constrained to `[A-Za-z0-9:._-]{1,160}` and carries only opaque workflow identifiers/labels.

## Validation

Validated with the repository-pinned Node 24.21.0 / pnpm 12.3.4 toolchain:

- contract generation/check: PASS;
- API typecheck: PASS;
- API unit tests: 48/48 PASS;
- targeted PostgreSQL integration: PASS, including semantic dedupe and authoritative Payment/Order join;
- Storefront typecheck and 77/77 tests: PASS;
- Admin typecheck and 9/9 tests: PASS;
- migration 0040 applied successfully to development and test databases.

Live PSP activation, provider redirect UX and production payment credentials remain separate Class-D/provider decisions and are not implied by this analytics implementation.
