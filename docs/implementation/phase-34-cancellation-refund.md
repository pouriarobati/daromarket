# Phase 34 — Cancellation & Refund Operations

Status: implemented.

## V1 policy

- Unpaid or failed orders can be cancelled immediately before shipment.
- Immediate cancellation releases a held inventory reservation.
- Paid orders never cancel immediately: a full-refund request is created first.
- A paid order moves to `refund_pending` while the provider result is unresolved.
- Refund success restores committed inventory exactly once, marks Payment refunded, and cancels the Order.
- Refund failure returns Payment/Order payment state to captured/paid and allows an operator retry.
- Authorized payments are not auto-cancelled; PSP-specific void semantics must be implemented by the selected provider adapter.
- Shipped, delivered, and already-cancelled orders are not cancellable through this V1 operation.
- Partial refunds are intentionally deferred because allocation across lines, tax and shipping needs a separate policy.

## Correctness

- Refund provider events are deduplicated by provider + external event id.
- Inventory restore is idempotent through the reservation `restored` state.
- Refund request, payment state, order state, inventory movement, audit and domain event changes are transactional.
- Retry reuses the existing refund aggregate rather than creating duplicate refund rows.

## Admin

Order Operations exposes one cancellation action. For paid orders it requires `payment.reconcile`. Payment detail shows refund state, amount, provider reference and failure code.
