# Phase 31 — Cart & Checkout Domain Completion

Status: implemented.

## V1 decisions

- Guest checkout is enabled.
- Iranian mobile number is required; email is optional.
- Anonymous carts use an opaque HttpOnly SameSite=Lax cookie and server-side token digest.
- Cart writes require optimistic owner-version checks and idempotency keys.
- Cart price and inventory facts are always re-evaluated from current domain state.
- Checkout captures recipient/address data and creates an immutable quote snapshot with a 10-minute TTL.
- Shipping and tax remain unresolved in this phase; Shipping owns those policies in Phase 36.
- No Order or inventory reservation is created here; those begin in Phase 32.

## Storefront flow

PDP → Add to Cart → /cart → /checkout → persisted Checkout Attempt → /checkout/{id}

## Safety / correctness

- Cross-origin unsafe storefront writes are rejected.
- Stale cart versions fail with precondition errors.
- Checkout start validates the cart quote fingerprint to detect price/inventory drift.
- Checkout quote and lines are append-only to the runtime role.
- Cart/Checkout responses are no-store and do not expose the anonymous owner token.
