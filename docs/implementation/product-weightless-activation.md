# Product activation without a verified shipping weight

Date: 2026-10-28
Scope: Admin onboarding, product activation/editing, bulk product operations and shipping integration.

## Previous decision

Product onboarding required a positive gross package weight and provenance, and
all product updates except a standalone deactivation rejected products with one
or more nonarchived SKUs lacking verified weights. This coupled catalog
visibility and product editing to shipping-provider readiness.

## Reason for change

Catalog activation and online sellability are business capabilities distinct
from shipping-provider parcel registration. Some imported products have no
verified gross weight even though they must remain discoverable and sellable.
A missing weight must not force operators to invent shipping facts.

## New decision

- Product onboarding accepts omitted `weightG` and
  `weightEvidenceSource`, including an active product. Its SKU starts with
  `weight_g = NULL`. Price, inventory and route setup remain unchanged.
- If either weight or evidence is supplied, require **both**, a strictly
  positive weight within the supported range, and evidence of the required
  length. Verification is recorded in SKU weight history as before.
- Single-product and bulk activation, and unrelated catalog edits, are no
  longer blocked by incomplete SKU shipping weights. They must still meet all
  existing validation, RBAC, optimistic-lock and business constraints.
- The dedicated SKU weight update continues to enforce provenance and weight
  validity. Admin catalog quality can continue to flag missing shipping data.
- Checkout and order capture retain their existing handling of unknown
  weights. Registration with Tapin/Tipax remains guarded: no guessed or
  fabricated weight may be sent to the provider.

## Trade-offs and follow-up

A product can be active and purchasable before parcel weight is verified.
Shipping operations must obtain verified weight before provider registration.
Track the count of shipments awaiting weight and keep staff-visible weight
completion in the shipping workflow. The Admin must not imply that activation
alone confirms shipping-provider readiness.

## Test acceptance

1. Onboarding with no weight/evidence creates an active product, priced SKU,
   inventory account and public route without an invented weight.
2. Supplying weight without evidence, evidence without weight, or zero weight
   fails validation without partial creation.
3. Single and bulk product activation, and unrelated metadata edits, succeed
   with a weightless SKU; SKU weight stays NULL.
4. Later verified weight update persists properly.
5. Existing shipping-provider guards remain unchanged.
