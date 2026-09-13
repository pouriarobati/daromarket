# Cart, checkout, payment and own orders

Paths are full `/api/v1` suffixes below. Auth `owner` = customer session or valid anonymous cart proof for that cart; guest checkout is **not thereby approved**. Account orders require customer realm ownership; public tracking requires a separately approved proof contract and is not enabled. Browser writes require CSRF/Origin/rate controls. I=Idempotency-Key, M=If-Match; [schemas](../schemas.md), [errors](../errors.md) and [conventions](../conventions.md) apply. Create201, queries/edits200; initiation202 if external outcome pending.

| Operation ID | Method / path | Auth | Request -> response | Validation / domain errors | Retry |
| --- | --- | --- | --- | --- | --- |
| cart.create | POST /storefront/carts | customer or preauth anonymous context | empty object -> CartView | owner/lifetime policy; new opaque token secure cookie only; PolicyUnresolved | I |
| cart.get | GET /storefront/carts/{id} | owner | ID -> CartView | reprice current facts; invalid items explicit, no silent deletion | - |
| cart.item.add | POST /storefront/carts/{id}/items | owner | CartItemWrite -> CartView | If-Match Cart; valid SKU/unit, additive semantics; InventoryUnavailable/Conflict | IM |
| cart.item.quantity | PUT /storefront/carts/{id}/items/{itemId}/quantity | owner | SetQuantity -> CartView | If-Match Cart; positive quantity, exact item ownership | IM |
| cart.item.remove | DELETE /storefront/carts/{id}/items/{itemId} | owner | empty object -> CartView | If-Match Cart; active intent, no order edits | IM |
| checkout.quote | POST /storefront/checkout-quotes | owner; guest eligibility gate | QuoteRequest -> Quote | mandatory identity/address/shipping/finance/source policy; InventoryUnavailable/PolicyUnresolved | I |
| checkout.quote.get | GET /storefront/checkout-quotes/{id} | attempt/cart owner | ID -> Quote | expiry explicit; no quote ownership by ID alone | - |
| checkout.submit | POST /storefront/checkout-submissions | owner; approved guest/customer | CheckoutSubmit -> CheckoutOutcome | body accepted versions, live quote; PriceChanged/InventoryUnavailable/QuoteExpired/IdempotencyConflict | I |
| checkout.outcome | GET /storefront/checkout-attempts/{id}/outcome | attempt/cart owner | ID -> CheckoutOutcome or `{state:open}` | recover same order after timeout, no provider assertion | - |
| payment.initiate | POST /storefront/payment-attempts | order/checkout owner proof | PaymentInitiate -> PaymentView or Pending | approved unpaid obligation/provider/no unknown active attempt; PaymentOutcomeUnknown/PolicyUnresolved | I |
| payment.status | GET /storefront/payments/{id} | order/checkout owner proof | ID -> PaymentView | read local verified/reconciliation state; never verify from query flag | - |
| account.orders | GET /account/orders | customer owner | CursorQuery -> CursorPage<OrderView> | placedAtDesc/id; only own immutable history | - |
| account.order | GET /account/orders/{id} | customer owner | ID -> OrderView | cross-owner404; no internal actor/provider data | - |
| account.order.cancel | POST /account/orders/{id}/cancellation-requests | customer owner | Reason -> OrderView | If-Match Order; only approved unpaid cancellation; InvalidStateTransition/PolicyUnresolved | IM |

Add-item increments existing quantity; SetQuantity replaces it. Cart display can retain an unavailable item with issues; eligibility is definitively checked at submission. No automatic login cart merge is defined until Q-CUS-01/02. Quote mismatch requires a new quote and explicit customer acceptance; server does not silently charge new totals. Checkout idempotency is backed by permanent cart/attempt/order uniqueness.

Provider return is a server-controlled navigation/status workflow; callback transport lives under a separate integration namespace with approved adapter verification/dedup. It is not a customer `mark-paid` endpoint. Approved anonymous checkout proof, if chosen, remains bound to that attempt/order and is distinct from knowing publicNumber. Reconciliation/remote retry never recreates an order. Real capture remains outside current authorization.
