# Checkout continuation and quote refresh — 2026-10-26

## Behavior

- Starting an owned cart with a valid unfinished checkout returns that checkout normally. Stale order-free start attempts retain the existing safe replacement behavior. Committed orders/payment uncertainty are not discarded.
- New owner-scoped, versioned, idempotent POST checkout/{id}/refresh snapshots current cart prices/weights in a new quote, retaining the checkout ID, recipient, and previous quote history. Cart and attempt locks serialize against order creation. Closed/ordered checkouts cannot be repriced.
- Review refreshes an expired quote on load or before order submission. Changed cart pricing refreshes in place; if the previous shipping method remains available it is quoted again and selected. The customer sees a notice and confirms the updated amount. Refresh never creates an order or starts payment. Actual stock/purchasability problems still require cart correction.
- Initial checkout errors use reason/status-specific messages. Connection/storage failures are distinguished where identifiable. Existing request identity and uncertain-payment recovery safeguards remain.
- The existing persisted manual_weight_review shipping method permits weightless products to be ordered and paid with deferred shipping charges. No fake weight or invented Tapin quote is supplied. The method/rate must remain enabled and cover the destination.

## Provider evidence and boundaries

Official Tapin postal API: https://docs.tapin.ir/Orders/CreateOrder/ marks postal_code, weight, package_weight, destination and service/package identifiers with required-field stars. Some starred properties accept null in the example, so presence and nullability are distinct. Retain the valid postal code requirement in our shipping checkout. Service credentials/configuration belong to the merchant, not customer inputs.

Official Tipax V4 guide: https://www.tapin.ir/wp-content/uploads/2024/12/follow-tapin-tipax-1.pdf pages 18–19 includes postal code, per-product weight, packaging, geographic coordinates and dimensions; it is an example rather than an exhaustive nullability schema. No live provider call was made.

RequestInProgress protects an unfinished operation; the transactional idempotency implementation normally serializes concurrent duplicates and replays completed responses. IdempotencyConflict means the same key was reused for a different request body/path/version. Neither condition warrants automatically creating another payment.

Digipay catalog validation currently checks order phone, nonempty lines, SKU code, brand and positive quantity. Provider seller/supplier/category/product-type configuration is separate. An ambiguous ticket means the provider may have accepted a request without the application receiving a conclusive response. Only the ticket is persisted, not the redirect URL; direct link recovery remains incomplete. This task does not remove that payment safeguard or claim to finish provider reconciliation.

## Validation

Targeted unit, integration, contract/type/build and browser suites are run with Node 24.21.0 and pnpm 12.3.4. Final release results are recorded separately; this document is not production approval. The UI audit's desktop pagination action was updated to match baseline 46c4c59, which already enables desktop infinite scroll.
