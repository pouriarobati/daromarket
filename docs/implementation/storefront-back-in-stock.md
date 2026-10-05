# Storefront Back-in-stock Subscriptions

Date: 2026-10-05

Status: **Provider-neutral subscription and authoritative readiness boundary implemented for SF-BL-032. External SMS delivery remains provider-gated.**

## Domain decision

Back-in-stock is a customer-owned, SKU-level subscription. It is not Inventory reservation, Wishlist or marketing consent, and it never changes stock.

A subscription can be created only when the requested SKU belongs to an active public Product and authoritative available quantity is zero. Inventory remains the sole source of truth for readiness.

## Contact ownership and privacy

- Subscriptions require an authenticated customer session.
- The destination mobile must be the same mobile previously verified through Customer OTP.
- Subscription persistence does not duplicate the phone number; it stores only a masked contact hint.
- The public contract does not expose customer identity, raw phone or internal inventory details.

## State model

- `active`: customer explicitly opted in while the SKU was unavailable.
- `ready`: the background worker observed authoritative available quantity greater than zero.
- `cancelled`: customer unsubscribed; cancelled rows are not returned by the public read model.

The worker checks active stock locations and uses `on_hand - reserved`, so a reserved-only quantity does not incorrectly trigger readiness.

A six-hour per-customer/SKU anti-flap window prevents rapid stock oscillation from repeatedly producing ready transitions.

## Public API

- `GET /api/v1/storefront/back-in-stock` — authenticated customer's visible subscriptions.
- `POST /api/v1/storefront/back-in-stock/subscriptions` — explicit opt-in; idempotent mutation.
- `DELETE /api/v1/storefront/back-in-stock/subscriptions/{id}` — explicit unsubscribe; idempotent mutation returning the refreshed list.

All routes are `no-store`. Mutations inherit the Storefront same-origin boundary and customer-owned idempotency handling.

## Storefront UX

- PDP renders the control only for authoritative `unavailable` inventory, not unknown availability.
- Signed-out shoppers are directed to the existing OTP login.
- Active state shows the masked verified destination and a cancellation action.
- Ready state communicates that authoritative inventory has returned.
- Account exposes current subscriptions using Product title and canonical Product URL; raw SKU identifiers are not customer-facing.

## Worker and delivery boundary

The API Worker evaluates readiness every bounded sweep and moves eligible subscriptions to `ready`.

**Important:** `ready` means the system has proven the inventory transition and the notification is eligible for downstream delivery. It is not evidence that an SMS was sent.

No real SMS provider/credential/provider callback contract is configured in this project yet, so this slice deliberately does not fabricate delivery. A provider adapter should later consume ready subscriptions with its own delivery idempotency, retry, receipt and permanent-failure policy before production SMS sending is enabled.

## Persistence

Migration `0037_back_in_stock.js` creates `back_in_stock_subscription` with:

- customer/Product/SKU ownership constraints;
- one active subscription per customer/SKU;
- explicit state/timestamp consistency checks;
- worker and account-read indexes;
- explicit runtime DML grants.

## Validation expectations

Publication requires generated-contract drift checks, API and Storefront lint/typecheck/tests, Storefront production build, repository integrity and `git diff --check`.

Migration application and external SMS delivery must not be claimed unless the corresponding environment/provider evidence exists.
