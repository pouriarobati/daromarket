# Phase 16 — Admin Merchandising & Homepage Composition

Status: In Progress — owner-independent merchandising/admin refinement PASS

## Scope confirmed by owner

Phase 16 Admin productization includes first-party merchandising controls for the Storefront Home and production-grade Catalog creation flows. Owner-supplied Snapp Market/Express screenshots are an IA/workflow reference only; Daromarket keeps its own branding and domain model.

## Homepage Template

Admin owns a versioned draft/publish composition for the homepage template. The published template is the sole source of Homepage content and ordering.

Authoritative rules:

- Storefront renders home.sections strictly in the order published by Admin.
- Storefront does not inject editorial, Category, Brand, Product or Banner sections outside the published template.
- If no Homepage Template revision is published, HomePageView.sections is empty.
- Empty/invalid section resources fail closed rather than being replaced by invented content.

Supported section types:

- mega_banner — exactly one active Banner.
- banner — exactly one active Banner.
- banner_list — exactly one active Banner List resource; ordering of Banners is owned by Banner List.
- product_collection — exactly one active Product Collection.
- landing_row — ordered active Landing resources.
- category_row — selected routed Categories/Subcategories; empty selection means all active routed Categories.
- brand_row — selected routed Brands; empty selection means all active routed Brands.

The builder supports ordering, drag/drop, move up/down, duplicate, optional title, max-items, enable/disable, discard unsaved changes, Save Draft and atomic Publish.

### Homepage read and publication budget

The public Home remains one bounded page-aggregate API, not one request per section. Mutable ProductCard facts are composed inside one read-only REPEATABLE READ snapshot and remain no-store under ADR 0012.

Publish enforces the safety policy in ADR 0022: at most 16 enabled sections, 48 ProductCards, 48 banner/landing/collection-lead media items and 96 Category/Brand navigation items. Per-section defaults/hard limits are owned by the shared Homepage composition policy and shown by Admin. Product Collections are capped at 8 cards per Home section.

Runtime clamps the same per-section limits defensively. Product Collection membership retains each collection's ordering, but ProductCard owner facts are hydrated once for the union of Home Product IDs. Homepage section references and merchandising resources use bounded batch reads.

For landing rows, max-items is the number of rendered landing cards after Landing resources are expanded; it is not the number of Landing resources to load.

## Product Creation

Product onboarding is a dedicated Admin flow.

Required:

- Product title.
- Initial base price in Toman.

Optional:

- Product description.
- Brand.
- Subcategory.

Business rules:

- Product + initial SKU + initial Price Timeline are created in one transaction.
- Admin accepts Toman for presentation/input; Pricing persists exact IRR through the existing Money boundary.
- Initial price must be a positive exact integer Toman value.
- A selected Subcategory must be active and must have a root Category parent.
- No Product Category is fabricated when Subcategory is omitted.

## Category / Subcategory

The Admin terminology is explicitly:

- کتگوری = root Category; it has no parent.
- ساب‌کتگوری = child of exactly one active root Category.

Creation flows are separate:

- Create Category.
- Create Subcategory.

Both require a slug.

Slug semantics:

- Slug is not a display-only field.
- Creation atomically reserves the public SEO route.
- Current public route pattern is /product-category/<slug>/.
- Category and Subcategory PLPs are resolved from that route claim by Storefront.
- Slug collisions fail rather than silently changing the requested slug.
- Subcategory creation rejects a parent that is itself a Subcategory.

Brand slug remains optional and uses the existing Brand SEO route-claim flow.

## Product Collections

A Product Collection has:

- required Admin name;
- optional Storefront display name;
- lifecycle: draft -> active -> archived;
- manual Product search/add;
- CSV Product-ID import;
- Brand selection;
- root Category selection;
- Subcategory selection;
- existing Product Collection selection;
- normalized public Search Query selection;
- optional inclusion of descendants for selected root Categories;
- sort modes: manual, newest, price ascending, price descending, discount descending and name ascending;
- optional minimum/maximum discount percentage.

The full source/rule configuration is available directly in Create Product Collection as well as Edit.

Selection semantics:

1. Manual Products, selected Brands, Categories/Subcategories, existing Collections and Search Queries are UNIONed.
2. Existing Collection sources resolve their current governed membership; cycles are rejected and active Collections require active source Collections.
3. Search Query sources reuse the normalized public search projection and only public/published Product matches.
4. If no source is selected, base set is all published Products.
5. Discount range is applied after source resolution.
6. Sort is applied after filtering; the destination Collection owns final ordering.
7. Manual order is authoritative for explicitly selected Products when manual sorting is used.
8. Nested Collection membership is bounded and fails closed instead of silently truncating an oversized source.
9. No best-selling/recommended/personalized ranking is fabricated before authoritative behavioral/order data exists.

## Banner

Banner is an independent Admin resource.

Fields:

- internal Admin name;
- optional display title;
- image and alt text;
- lifecycle;
- target mode;
- display ratio.

Target modes:

### Link

A direct internal target path is required.

### Dynamic

An entity type and entity are required. Supported types:

- Product Collection;
- Brand page;
- Category page;
- Subcategory page;
- Product.

Admin provides entity-specific search after the dynamic type is selected.

Activation fails closed unless the target is public:

- Brand must be active and have a public route.
- Product must be published and have a public route.
- Category/Subcategory must be active, match the selected taxonomy type and have a public route.
- Product Collection must be active and have a Storefront display name.

Storefront resolves the final target path from authoritative route ownership instead of persisting a duplicated URL.

Supported Banner ratios:

- 21:9
- 16:9
- 3:1
- 2:1
- 1:1

The selected ratio is returned through HomeBannerView and applied as the actual Storefront banner aspect ratio.

## Banner Lists

Banner List is an independent top-level Admin capability and is not nested under Homepage Management.

A Banner List owns:

- required Admin name;
- optional display name;
- ordered Banner IDs;
- lifecycle.

Only active, ready Banners may be activated inside an active Banner List.

Homepage banner_list sections reference a Banner List resource, not a duplicated raw array of Banner IDs. The Banner List owns internal Banner ordering.

## Dynamic Product Collection Page

Dynamic Banner targets can link to Product Collections.

Storefront now exposes /collection/<uuid>/.

The page renders the authoritative resolved Product Collection using canonical ProductCard components. It is currently noindex,follow because collections do not yet own an SEO slug/canonical content contract.

## Landing Resources

Landing resources own internal Admin name, display title, optional subtitle/image, required internal target path and lifecycle.

## Brand Admin

Brand Create/Edit is a dedicated Admin route with required name, optional description/logo/slug, archive/disable and guarded permanent delete.

## Deferred

- Campaign/Promotion attribution requires Promotion and event domains.
- Best-selling/recommendation ranking requires authoritative Order/analytics data.
- External Banner URLs are not enabled by this slice; link currently means an internal Storefront path.
- SEO-indexable Product Collection slugs are deferred until Collection SEO ownership is explicitly designed.
