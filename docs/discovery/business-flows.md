# Business flow reverse engineering

Labels follow [methodology](methodology.md). A visible button is evidence of an affordance, not proof a transaction completed.

## Product discovery

**Actor:** anonymous visitor. **Goal:** find and evaluate relevant products. **Preconditions:** public site access; catalog entries exist.

**Main flow (Observed navigation):**
1. Homepage offers category/audience/brand shortcuts and a product-search form (E074).
2. A listing/search response shows products and refinement controls (E025/E032/E080).
3. Visitor follows a PDP link to product information (E052–E058).

**Alternative flows:** article → product/category (E050/E051); brand archive → product (E037/E038); sale/in-stock/price/sort combination (E026/E064); product options (E058); no-result search (E084/E085).

**Business rules:** Observed character-pair equivalence in tested queries; availability and sale are distinct dimensions; some products require option choice. **Required data:** published product/content references, taxonomy, brand, options, media, money/availability. **Dependencies:** Catalog, Search, Pricing, Inventory, Content. **Edge cases:** no price, unavailable option, empty/typo query, inconsistent shortcut label, sitemap-listed 404. **Evidence level:** Observed HTML responses and links; interactive UX and ranking algorithms unknown.

## Purchase

**Actor:** prospective customer. **Goal:** acquire selected items. **Preconditions:** a sellable product/option and permitted quantity; customer/fulfillment/payment eligibility remains business-confirmed scope.

**Main flow:**
1. PDP presents quantity/add-to-cart for eligible simple products, or count selection for E058 (**Observed affordances**).
2. Add one item, review cart, update to two, reload and retain the total (**Observed HTTP session C003–C006**).
3. Retrieve checkout review and customer/address/payment controls (**Observed C007**); filling details, shipping calculation and final validation were not performed.
4. Initiate/verify payment and establish order outcome (**Unknown; not attempted**).

**Alternative flows:** Observed empty checkout → cart (E042); unavailable PDP lacks purchase form (E054/E056/E057); unpriced E055 also lacks it. Failed payment, partial stock, coupon rejection, cancellation, retry, and refund are **Recommendation** scenarios for future requirements, not current observations.

**Business rules:** empty-cart gating, ordinary add/update, same-session persistence and zero-quantity removal were directly verified. C005's two-unit total is 316,600 Toman; C008/C009 confirm cleanup. General stock/quantity bounds and final guest eligibility remain unknown. No assumption that payment precedes order creation or vice versa. **Required data:** observed checkout contact/address fields and review amounts; proposed stable SKU/options, stock decision and payment references. **Dependencies:** Cart, Checkout, Catalog, Pricing, Inventory, Promotion, Customer, Payment, Order. **Edge cases (Recommendation):** stale prices, racing purchases, retries/out-of-order payment evidence, abandonment, reconciliation mismatch. **Evidence level:** Observed through populated checkout retrieval; purchase submission/payment/order lifecycle Unknown / Requires Business Confirmation. See [session evidence](../../references/current-site/cart-session/README.md).

## Customer

**Actor:** visitor/customer. **Goal:** authenticate and view own profile/orders. **Preconditions:** valid approved identity mechanism; existing account is not created for this audit.

**Main flow:** account/order URL → login gate is **Observed** (E028/E029). Login submission → session → account navigation → order history is **Unknown**. **Alternative flows:** source exposes password/OTP/registration/recovery affordances; public tracking form asks order ID and email (E043), but it was not submitted.

**Business rules:** anonymous account/order entry is gated; successful ownership enforcement, session policy, and guest checkout are unverified. **Required data:** identity/contact fields observed in forms; profile/address/history details unknown. **Dependencies:** Identity, Customer, Order, Notifications (proposed). **Edge cases (Recommendation):** wrong/expired OTP, forgotten password, account merge, revoked session, another customer's order reference. **Evidence level:** Observed entry and form source; authenticated states unavailable.

## Catalog administration

**Actor (Recommendation):** authorized catalog editor, commercial operator, inventory operator, publisher, and audit reviewer; final role separation needs approval. **Goal:** operate first-party commerce without direct database/developer work. **Preconditions:** approved permissions and validation policy.

**Main flow (Recommendation):**
1. Create a draft product with stable identity and descriptive data.
2. Assign taxonomy/brand/attributes and media; define sellable option combinations.
3. Authorized staff set explicit-unit prices and inventory/availability.
4. Validate required content, SEO fields, and option consistency; preview.
5. Authorized publisher publishes; staff can later unpublish/archive with history.

**Alternative flows (Recommendation):** validation failure; unavailable/unpriced informational product subject to confirmed policy; price/stock correction; category/slug change requiring URL review; media replacement; bulk import with per-row outcomes.

**Business rules (Recommendation):** least privilege; audited changes; no destructive removal of historical order references; no product publication based on invented data; price/stock/publication are separate controls. **Required data:** Product, SKU, Attribute, Brand, Category, Media, Price, inventory movement, status, SEO metadata and audit identity. **Dependencies:** Catalog, Pricing, Inventory, Identity, Admin, Content, SEO. **Edge cases:** duplicate SKU, conflicting option combinations, referenced media deletion, taxonomy cycle, concurrent edits, accidental publication. **Evidence level:** future Recommendation derived from E052–E058 and the approved ownership constraint; **no private Admin workflow was observed**.
