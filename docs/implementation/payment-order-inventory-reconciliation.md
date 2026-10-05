# SF-BL-041 — Payment / Order / Inventory Reconciliation Dashboard

Status: Implemented.

## Scope

This slice adds an operational reconciliation surface over authoritative Order, Payment and Inventory state. It detects bounded state divergence without silently changing payment, order or inventory facts.

Detected issue classes:

- expired Inventory reservation that is still `held`;
- Order → Reservation ownership mismatch;
- paid/refunded Order without a committed/restored Reservation;
- unpaid/failed/authorized Order with committed/restored inventory;
- Payment aggregate versus Order payment-status mismatch;
- Payment amount versus Order final-total mismatch;
- captured Payment Attempt while the Payment aggregate is not captured/refunded;
- Inventory Account reserved balance versus the sum of active held Reservation lines.

The report is capped and exposes only operational identifiers/state needed to trace the owning Order, Payment, Reservation or Inventory Account.

## Repair policy

The default report is read-only.

The only repair action implemented by this slice is an explicit **Expire Reservation** command for a Reservation that is both:

1. still `held`; and
2. already past `expires_at`.

That command reuses the existing authoritative Inventory reservation expiry workflow. It releases reserved balances, marks the Reservation expired, emits the existing operational notification, and cancels a still-pending Order according to current domain behavior.

The repair requires `inventory.adjust` and is separately audited. Financial mismatch, provider state, Payment amount/state, Order payment status and Inventory balance anomalies are **not** automatically rewritten by this dashboard.

## Admin UX

The Admin route `/operations/reconciliation` provides:

- total / Critical / Error / Warning summary;
- filtering by severity and issue class;
- links to owning Order and Payment;
- Inventory Ledger navigation for inventory balance mismatches;
- current Order / Payment / Reservation states and amount comparison;
- explicit repair button only when the backend returns the approved repair action and the operator has permission.

## API

- `GET /api/v1/admin/operations/reconciliation`
  - requires `order.read`, `payment.read`, `inventory.read`
  - read-only.
- `POST /api/v1/admin/operations/reconciliation/reservations/{id}/expire`
  - requires `order.read` and `inventory.adjust`
  - rejects missing, non-held or not-yet-expired reservations.

No provider reconciliation endpoint or financial auto-correction is introduced.

## Validation

Repository-pinned Node 24.21.0 / pnpm 12.3.4 validation:

- contract generation/check: PASS;
- API typecheck/lint: PASS;
- API unit suite: 54/54 PASS;
- dedicated PostgreSQL reconciliation integration: 1/1 PASS;
- Admin typecheck/lint/test: PASS, 9/9 tests;
- Admin production build: PASS, 402.5 KiB entry bundle under the 450 KiB budget;
- repository integrity and Git diff checks are part of final branch validation.

The integration case proves that expiring a stale held Reservation does not rewrite an intentionally divergent Payment amount/state or Order payment status; those exceptions remain visible for explicit operational handling.
