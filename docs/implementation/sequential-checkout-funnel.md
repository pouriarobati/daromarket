# Sequential Checkout Funnel and Trusted Attribution

Status: **Implemented**

## Scope

SF-BL-058 replaces ambiguous independent stage counting with an explicitly versioned ordered checkout funnel while retaining raw reach for diagnostic use.

## Definition

The Admin report exposes `definitionVersion = sequential-v2`.

- **Reach** answers whether a Session reached each stage at all inside the selected 1/7/30-day window. It does not imply sequence.
- **Sequential stages** require Cart → recipient → shipping → review in timestamp order. Order creation must then be server-attributed to the same measurement Session after review. Payment initiation and paid status are derived only from authoritative Order/Payment/PaymentAttempt records attached to that trusted Order.
- Later sequential counts cannot exceed the predecessor cohort. Conversion and drop-off are therefore bounded by construction.

## Trusted attribution

- Storefront analytics requests no longer control their persisted Session ID. The API replaces the client-provided value with the server-owned Feature Flag/measurement Session.
- Checkout start establishes that server measurement Session early enough to avoid an analytics/order first-request race and preserves both measurement and checkout-recovery cookies.
- Successful Order creation writes `checkout_order_attribution(order_id, session_id)` in the same transaction as checkout conversion.
- Browser-authored `order_created` events remain usable as telemetry but do not authoritatively establish purchase, payment, or revenue.

## Edge-case semantics

- Direct Checkout entry without Cart contributes to raw recipient Reach but not to the ordered recipient cohort.
- Duplicate semantic events remain deduped by the existing event contract.
- Out-of-order events do not advance the sequential cohort.
- Multiple Orders are de-duplicated to Session counts for funnel reporting while financial state remains Order-owned.
- Delayed payment is counted from the current authoritative Order/Payment state for a trusted attributed Order.
- Cancelled, failed and open/unpaid outcomes remain separate operational outcomes and are not inferred from browser events.

## Validation

- API lint, typecheck and 59/59 unit tests pass.
- Admin lint, typecheck and 10/10 tests pass.
- Full PostgreSQL integration suite passes 22/22 after migration 0049.
- Integration coverage proves raw Reach can exceed the ordered cohort for direct entry while trusted Order/Payment stages remain attributable.
- Migration validation passes clean install, partial-to-latest, repeat no-op, runtime boot and privilege checks.
