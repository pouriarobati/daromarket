# Durable Checkout Order Recovery

Status: **Implemented and validated for SF-BL-055.**

## Decision

Order creation remains authorized by the active anonymous Cart and protected by the existing idempotency boundary. A separate Checkout recovery capability is issued when Checkout starts, before an Order can be committed.

The recovery capability is an HMAC-SHA256 value scoped to the Checkout Attempt and the server security key. It is carried only in an HttpOnly, SameSite=Lax cookie. Production HTTPS uses a `__Host-` cookie with `Secure`; local HTTP uses the local-safe cookie profile. The capability is not placed in a URL and neither order number nor guest phone is accepted as authorization.

A new read-only endpoint exposes the existing non-PII `CustomerAccountOrder` tracking view for the exact Checkout Attempt after an Order has been created.

## Recovery behavior

- Checkout start issues the recovery cookie.
- Before Order creation, the recovery endpoint returns not-found and cannot fabricate a result.
- After Order creation, reload/navigation can recover the committed Order without repeating the mutation.
- If the Order POST response is lost, Storefront attempts recovery before surfacing a retry.
- A newly created Cart replaces only the Cart cookie; the Checkout recovery capability remains usable.
- A caller without the opaque recovery capability receives not-found even when it knows the Checkout Attempt id or Order number.
- Guest tracking exposes operational Order, Payment and Shipment state without customer PII.

The cookie is session-scoped; no new retention period was invented.

## Validation

Validated on 2026-10-07:

- API lint and typecheck: PASS;
- Storefront lint and typecheck: PASS;
- Storefront tests: 88/88 PASS;
- API integration tests: 22/22 PASS;
- clean/partial/replay migration and runtime boot validator: PASS;
- repository integrity and diff checks: PASS.

Integration coverage includes pre-commit recovery rejection, missing-capability rejection, post-commit recovery and recovery after a subsequent Cart is created.
