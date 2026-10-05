# SF-BL-045 — PDP Functional Enrichment

Status: Partially implemented; remaining delivery/product-spec enrichment is source-gated.

## Implemented authoritative enrichment

The current PDP already exposes the enrichment whose owning contracts exist:

- first-party Reviews & Ratings with derived aggregate summary and verified-purchase evidence;
- related-product recommendations with explicit strategy/basis provenance;
- Product Brand when assigned;
- governed Product short description and body blocks;
- authoritative current availability and selling/promotion facts;
- Product and BreadcrumbList structured data, including aggregate rating only when real published reviews exist.

These surfaces remain progressive: missing optional data does not block PDP rendering or the core Cart action.

## Delivery estimate decision

A PDP-level delivery ETA is **not** added by this slice.

The Shipping domain stores method ETA bounds, but eligible methods/rates are selected only after an authoritative Checkout address is known. The current resolver requires both province and city and filters active zone/rate/method rules for that address before returning `etaMinDays` / `etaMaxDays`.

Showing a PDP ETA before that address exists would therefore be an inferred commercial claim rather than an authoritative delivery promise. The PDP continues to state that shipping time/cost is resolved during the shipping/review step.

A future PDP estimate requires an explicitly approved pre-checkout location contract (for example a selected delivery location/postcode/province) and deterministic Shipping ownership.

## Structured product information decision

The Catalog schema contains Attribute Definition / Attribute Value foundations, but the current Product read path intentionally returns an empty product-attribute projection and there is no authoritative Product attribute assignment read contract to expose on PDP.

The Storefront therefore does not fabricate specification rows from titles, descriptions, SKU codes or internal identifiers. When Catalog exposes owned attribute assignments with public labels/units, PDP can render them as a structured specification list without changing this decision.

## Scope conclusion

SF-BL-045 is complete for currently available authoritative Reviews/Ratings, related Products, Brand/content and schema.org Product/Breadcrumb data. Delivery ETA and richer specification rows remain explicitly source-gated rather than silently guessed.

This status satisfies the backlog requirement that enrichment be progressively available and not block core purchase functionality, while preserving the rule that health/trust/commercial claims require authoritative ownership.
