# Phase 16 — Admin Merchandising & Homepage Composition

Status: In Progress

## Scope confirmed by owner

Phase 16 Admin productization includes first-party merchandising controls for the Storefront Home and richer Brand management. Snapp Express panel screenshots are an IA/workflow reference only; Daromarket does not copy its visual implementation.

### Homepage Template

Admin owns a versioned draft/publish composition for the homepage template. Sections are ordered explicitly and may be enabled/disabled independently.

Supported section types:

- mega_banner — exactly one active Banner resource.
- banner — exactly one active Banner resource.
- banner_list — an ordered list of active Banner resources.
- product_collection — exactly one active Product Collection.
- landing_row — an ordered list of active Landing resources.
- category_row — an ordered category row; an empty selection means all active routed categories.
- brand_row — an ordered brand row; an empty selection means all active routed brands.

category_row and brand_row are the additional Phase 16 recommendations because they provide high-value discovery primitives without inventing Promotion or editorial-content domains.

The editor supports section ordering, optional display title, max-items, enable/disable, draft save and atomic publish. Publishing validates all referenced resources and refuses inactive dependencies.

### Product Collections

A Product Collection has:

- required Admin name;
- optional Storefront display name;
- lifecycle: draft -> active -> archived;
- explicit manual Product selection;
- CSV Product-ID import in the Admin UI;
- Product search and add in the Admin UI;
- Brand selectors;
- Category/Subcategory selectors;
- optional inclusion of descendant categories;
- sort modes: manual, newest, price ascending, price descending, discount descending and name ascending;
- optional minimum/maximum discount percentages.

Selection semantics are authoritative:

1. Explicit Product IDs, selected Brands and selected Categories are source selectors and are UNIONed.
2. If none of those selectors exist, the base set is all published Products.
3. Category selectors may recursively include descendants when enabled.
4. Discount range is applied after source selection.
5. Sort is applied after filtering.
6. No best-selling/random/recommended sort is invented before authoritative behavioral/order data exists.

### Banner and Landing resources

Banner resources own an Admin name, optional display title, image, alt text, optional internal target path and lifecycle.

Landing resources own an Admin name, display title, optional subtitle/image, required internal target path and lifecycle.

Media uses the existing Media domain and ready-asset boundary; Home publication rejects inactive resources.

### Brand Admin

Brand Create/Edit is a dedicated Admin route rather than an inline catalog form.

Supported fields/capabilities:

- required Brand name;
- optional Brand-page description;
- optional Brand logo using the existing Media domain;
- optional SEO slug using the existing route-claim/SEO domain;
- Archive/Disable;
- permanent Delete only after Archive and only when there are no Product, SEO Route, Product Collection or Homepage references.

This guarded deletion policy preserves SEO and referential integrity. Referenced Brands must remain archived rather than being physically deleted.

## Deferred

- Campaign/Promotion rules and performance require a Promotion domain.
- Best-selling/recommendation sorting requires authoritative Order/analytics data.
- Rich editorial/story sections require a governed Content model.
- Storefront rendering of the published Home Template is the next integration gate; Admin composition is not considered end-to-end complete until the published revision is consumed by the Storefront.
