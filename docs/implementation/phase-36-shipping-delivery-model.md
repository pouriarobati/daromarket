# Phase 36 — Shipping & Delivery Model

Status: implemented.

## Scope

- Durable shipping zones with province/city membership.
- Shipping methods with tracking policy and ETA ranges.
- Exact IRR shipping rates with optional free-shipping thresholds.
- Checkout shipping option discovery from the delivery address.
- Explicit shipping selection before an order can be created.
- Selected shipping method/rate snapshot is copied into the checkout quote and order.
- Shipment lifecycle with optimistic concurrency, tracking code, carrier reference and event history.
- Admin Shipping & Delivery workspace for operational configuration.
- Order Operations exposes shipment state and shipment updates.
- Storefront Checkout exposes shipping options and recalculates the authoritative total after selection.
- Tax is an explicit backend configuration in basis points; production requires the value to be configured.

## Validation

- API typecheck: pass.
- Admin typecheck: pass.
- Storefront typecheck: pass.
- Admin production build: pass.
- Storefront production build: pass.
- Contract check: pass.
- Integration suite: 9/9 pass.
- Migration validator: clean install, partial-to-latest, repeat no-op and runtime boot pass.
- Test database schema drift was detected and corrected by applying migration 0022 before the final regression run.
