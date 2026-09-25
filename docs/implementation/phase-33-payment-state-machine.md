# Phase 33 — Payment Gateway & State Machine

Status: implemented.

## Scope

- Provider-agnostic Payment aggregate per Order.
- Bounded Payment Attempts with idempotency keys.
- Provider event deduplication by provider + external event id.
- Explicit states for pending, authorized, captured, failed and refunded.
- Capture commits the held inventory reservation atomically and confirms a pending Order.
- Failed provider outcomes update Payment and Order payment status without releasing the reservation prematurely.
- Provider callbacks are accepted only through the verification boundary represented by PaymentProvider.
- Admin payment list/detail exposes attempts, provider references and failures.
- Payment captured/failed domain events and audit records are emitted.

## Gateway boundary

The core does not hard-code a PSP. A concrete Iranian PSP adapter must implement PaymentProvider.start and PaymentProvider.verifyCallback after the provider is selected and credentials are available. No fake production gateway is introduced in this phase.

## Correctness

- Duplicate callbacks are idempotent.
- Captured/refunded payments are terminal against duplicate provider events.
- Order total and Payment amount are asserted equal before capture.
- Inventory reservation commit, payment capture and order confirmation share one transaction.
