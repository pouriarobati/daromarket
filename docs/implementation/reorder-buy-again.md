# SF-BL-048 — Reorder / Buy Again

Status: Implemented.

## Decision

Buy Again creates a **new Cart** from a customer's owned historical Order. It never replays historical price, promotion, stock or cart state.

The historical Order supplies only the SKU identity, historical display title for skipped-line explanation, and requested quantity. Every line is re-evaluated against current Product/SKU status, current authoritative Pricing and current available Inventory before it can enter the new Cart.

## Flow

1. The authenticated customer selects **خرید مجدد در سبد جدید** on an owned Order.
2. The backend verifies Order ownership and reads its immutable Order lines.
3. Duplicate SKU lines are consolidated deterministically.
4. Current Product/SKU activity, current selling price and current available Inventory are evaluated.
5. Fully eligible lines are inserted into a newly created Cart.
6. Ineligible lines are skipped with a bounded reason.
7. The new Cart cookie replaces the browser Cart only when at least one line was eligible.
8. Storefront publishes the returned authoritative Cart into shared Cart state and shows the result before navigation.

If no line is eligible, no new Cart cookie is issued and the customer's existing Cart remains unchanged.

## Skip reasons

The public result exposes only bounded customer-actionable reasons:

- `product_unavailable`
- `sku_unavailable`
- `unpriced`
- `insufficient_inventory`
- `quantity_limit`

The Storefront maps these codes to Persian customer-facing copy. Internal Product/SKU IDs and raw domain errors are not rendered.

## Correctness rules

- Historical prices and promotions are never reused.
- Historical stock is never reused.
- The full historical quantity must currently be purchasable; the system does not silently reduce quantity.
- Maximum quantity remains the current Cart boundary.
- Order ownership is mandatory.
- POST is idempotent; the replacement Cart token is derived deterministically from the authenticated customer, source Order and idempotency key.
- A replay of the same request returns the same result and Cart identity.
- Existing Cart contents are not merged into the reorder Cart.

## Validation

Validation covers contract generation/check, API typecheck/lint/unit tests including reorder eligibility rules, Storefront typecheck/lint/tests/build, and repository diff/integrity checks.

Production deployment is not implied by this implementation.
