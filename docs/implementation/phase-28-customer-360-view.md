# Phase 28 — Customer 360 View

Status: implemented.

## Scope

- Durable customer profile boundary linked to customer identity principals.
- Customer list with masked contact hints.
- PII-aware search: phone/email matching requires `customer.pii.read`.
- Customer 360 detail with profile status, marketing consent, order count, non-cancelled lifetime order value, last order, recent orders and support notes.
- Full phone/email are returned only with `customer.pii.read`.
- PII detail views are recorded in the Admin audit log.
- Support notes are durable and audited.
- Order history is read from the Order domain; no customer-side duplicate order data is created.
- Empty-state behavior remains valid until Customer/Auth/Checkout begins creating customer profiles.

## Validation

- API typecheck: pass.
- Admin typecheck: pass.
- Contract generation/check: pass.
- Admin production build, integration regression suite and migration validator required before merge.
