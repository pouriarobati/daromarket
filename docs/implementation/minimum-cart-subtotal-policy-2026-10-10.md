# Minimum cart subtotal policy — 2026-10-10

## Decision and scope

A single first-party global checkout policy controls the minimum allowed merchandise subtotal. The authoritative basis is the Cart's effective **post-promotion merchandise subtotal** in exact IRR, **before shipping and tax**. The Admin enters the setting in Toman (1 Toman = 10 IRR); zero disables the limit. Initial migration is zero to preserve existing purchase behavior until an authorized operator explicitly changes it.

- Admin: `/settings/checkout`, staff read capability `pricing.read`, mutate capability `pricing.change`, optimistic `If-Match` owner version and idempotency key, staff audit trail including stated reason.
- API: `GET/PUT /api/v1/admin/checkout-policy`; the Cart response includes `minimumOrderSubtotalIrr`, and its quote fingerprint includes policy version.
- Storefront: display minimum and remaining amount in Cart; block navigation to Checkout while below minimum. Checkout form independently blocks input/submission and points back to the Cart.
- Backend: start-checkout and final order creation both enforce current minimum under a shared PostgreSQL row lock. Concurrent Admin updates cannot overtake final validation. A changed policy invalidates the former quote fingerprint, forcing re-evaluation before purchase.
- Safe errors: HTTP 409 Conflict with `reasonCode=MinimumOrderSubtotalNotMet`; no provider secrets or arbitrary user data.
- Source of truth: `commerce_checkout_policy` seeded with version 1 and zero, migration `0069_minimum_checkout_subtotal.js`.

## Edge cases and expected behavior

| Scenario | Result |
| --- | --- |
| Setting 0 IRR | Disabled; current checkout behavior preserved |
| Cart below minimum | Required amount displayed; Checkout unavailable |
| Cart exactly at minimum | Checkout allowed |
| Cart reaches minimum only with shipping included | Blocked; shipping excluded |
| Promotion reduces subtotal below minimum | Blocked based on effective net item amount |
| Admin changes minimum after Checkout started | Existing quote cannot be used to create an order without current-policy validation |
| Cart or payment mutation replay | Existing idempotency and owner-version contracts remain authoritative |
| Admin without `pricing.change` | Read-only view and API write denied |

## Validation / release gates

Run pinned Node 24.21.0 / pnpm 12.3.4. Execute `pnpm contracts:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:integration`, `pnpm build`, `pnpm format:check`, and targeted Cart/Checkout E2E. Apply migration 0069 to staging before deploying API; verify admin Save, Cart/Checkout and eventual Order via a real staging browser. Set policy explicitly and validate both lower and boundary amounts. **No database migration or production policy activation is implied by committing code.**
