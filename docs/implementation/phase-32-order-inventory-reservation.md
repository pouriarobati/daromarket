# Phase 32 — Order Creation & Inventory Reservation

Status: implemented.

## Scope

- Checkout creates an Order only from an unexpired `ready` immutable checkout quote.
- Order lines, cart conversion, checkout closure and inventory hold are atomic.
- Inventory reservations use deterministic account locking and a 15-minute hold.
- Held reservations can be committed by Payment or released/expired safely.
- Reservation commit decrements both `on_hand` and `reserved`.
- Release/expiry decrements only `reserved`.
- Expiry cancels still-pending orders through the worker sweep.

## Architecture

- Reservation hold/release/commit movements are recorded in Inventory Ledger.
- Service-originated movements retain `actorServiceCode`.
- `order.created.v1` is a validated Outbox owner event.
- Delivery resolution creates a new immutable checkout quote.
- Existing checkout quotes are never mutated.
- Shipping remains unresolved until Phase 36; no free-shipping assumption is embedded.

## Validation

- API typecheck: pass.
- Contract generation/check: pass.
- Integration regression suite: 8/8 pass.
- Migration validator: pass.
- Order creation + held reservation are covered by integration.
