# ADR — Legacy Missing Shipping Weight and Manual-Review Checkout (2026-10-20)

## Context / Previous Decision

Missing gross SKU weight previously blocked Tapin/Tipax quote and order progression with `ShippingProductWeightMissing`. All 1,757 active SKUs in the current local catalog have no verified weight. Reporting estimated product-content weight as gross parcel weight is unsafe.

## New Decision

- For checkout snapshots containing one or more missing/nonpositive item weights, display an explicitly named `manual_weight_review` shipping method as a _real configured static rate_ in each eligible shipping zone, with an order-time shipping charge of IRR 0 **only because shipping is not charged yet**. Do not represent this as free delivery.
- Disclose before order/payment that shipping price and delivery schedule are pending separate customer agreement. The customer payment does not include postage.
- Preserve all quote/order lines with their original nullable shipping-weight snapshots. `shippingProvider=null` and `shipment.registration_state=not_required` prevent any automatic Tapin/Tipax registration. Do not submit a partial-weight carrier quote, fabricated grams, or a guessed price.
- Write an Admin Operations notification per manual-review Order, requiring verified gross SKU/package weight, a separate agreed shipping charge and human fulfillment before handing off to a carrier. The shipping method code itself is a durable, actionable status, **not an independent mutable Boolean flag**.
- For normal fully weighted carts, hide the fallback; continue the ordinary provider quote and fulfillment pipeline.
- Require a source-backed, strictly positive gross shipping weight (up to 30,000 g) on new product onboarding. The SKU evidence ledger remains authoritative.
- Reject Admin product edits if any non-archived SKU still lacks positive weight. Existing legacy records remain readable and dedicated SKU weight edits remain available, allowing remediation before editing; the product editor explains the prerequisite.

## Scope / Trade-offs

- "Order can proceed without known weight" is limited to otherwise valid carts, permitted delivery zones, correct addresses, stock and payment. Invalid purchases are not silently accepted.
- Separate/manual carrier charges require explicit customer consent and operational accounting; no automatic second capture or unconsented charge is added to the order.
- This is **not** provider acceptance or an active Tipax integration. Provider credentials, live quotes and registrations remain independently blocked.
- Migration `0077` installs the fallback for currently active zones. When adding new zones, operators must ensure a corresponding `manual_weight_review` rate exists; future automated zone-provisioning remains a follow-up.
- Old checkout attempts retain immutable snapshots. They can select the manual fallback if still valid; editing SKU weights does not rewrite already created quotes.
- Do not remove this method automatically until all required weights and provider integration acceptance have been verified.

## Acceptance Evidence

- API, Admin, Storefront static contract tests, isolated PostgreSQL migrations (`0076`, `0077`) and read-only database checks.
- A complete customer-facing checkout-to-order E2E with the local payment simulator, visible Admin notification, and manual parcel workflow must be accepted before Production activation. Never test by sending a real carrier registration.
