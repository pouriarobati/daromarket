# Late Payment Capture Reconciliation

Status: **Durable capture/reconciliation implemented; compensation execution remains PSP/policy-gated**

## Problem

A payment provider can report a successful capture after the checkout inventory reservation has already expired or been released. Previously, capture processing called the inventory commit first. If the reservation was no longer held, the transaction failed and rolled back the provider event together with the payment result.

That behavior could lose the durable local record of money that the PSP says was captured.

## Decision

Provider capture is financial truth and is recorded durably even when fulfillment can no longer commit the original reservation.

For a `captured` provider event:

- the provider event remains idempotently persisted;
- the Payment and Payment Attempt become `captured`;
- the Order `payment_status` becomes `paid`;
- a `held` reservation follows the normal inventory commit path;
- an already `committed` reservation remains idempotent;
- an `expired`, `released` or otherwise non-committable reservation is **not** force-committed and inventory is not decremented;
- a non-committable reservation prevents automatic Order confirmation;
- the existing Order state is preserved (for example, expiry may already have cancelled it);
- an error notification and audit entry identify the Order for operations;
- the existing Reconciliation report surfaces the state as the critical issue `paid_reservation_not_committed`.

## Deliberately not automated

This change does **not** choose between:

- re-reserving inventory;
- substituting stock;
- refunding automatically;
- asking the customer to retry;
- any PSP-specific compensation operation.

Those are business/PSP policy decisions and remain launch-gated.

## Replay safety

The existing unique provider event key `(provider_code, external_event_id)` remains the idempotency boundary. Replaying the same capture does not create a second provider event or repeat inventory mutation.

## Validation

- API lint/typecheck and unit suite pass.
- PostgreSQL integration includes a late-capture fixture with an expired reservation.
- The fixture proves the provider event and captured Payment survive, the Order is paid while its cancelled state is preserved, the reservation remains expired, no inventory commit is attempted, an operations notification is created, and Reconciliation reports `paid_reservation_not_committed`.
- The same provider event can be replayed without duplication.
- Full integration and migration validation pass.

## Remaining production gate

Real PSP sandbox/production callback timing, unknown-outcome handling, refund/re-reservation policy, operator runbook ownership and compensation execution evidence still require provider/business approval. This implementation closes the data-loss/rollback hazard but does not pretend those policy decisions are resolved.
