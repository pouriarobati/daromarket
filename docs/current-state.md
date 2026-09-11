# Phase 01 current-state summary

Historical Phase 01 evidence summary. The later [Phase 02 target architecture](architecture/target-architecture.md) and [project status](project-status.md) supersede the phase/technology-next-step statements below, without changing these observations or claiming previously untested behavior is verified.

Date: 2026-09-11. Status: **bounded public discovery and requirements drafting complete, with explicit validation gaps**. This does not mean business rules, authenticated workflows, or proposed requirements have been approved.

## Platform Overview

Daromarket presents a Persian/RTL pharmacy-oriented commerce storefront with supplement, sports nutrition, cosmetic/hygiene, and mother/child catalog areas. This is an observed public presentation, not an assertion about legally permitted sales or backend architecture. Daromarket's approved future ownership constraint remains authoritative.

The read-only crawl recorded **89 captures / 88 distinct request URLs**, including robots, 19 sitemap responses (two entry points and 17 leaf files), and 69 HTML responses representing 62 distinct final URLs. One sampled page returned 404; 88 captures ended in 200. Seven unique PDPs span four assortment areas and include purchasable, discounted, unavailable, unpriced, and variable products. Two variant query URLs and a product slash alias were additionally checked. A separate authorized anonymous cart session added **nine captures** (six GETs, three cart-related POSTs), bringing the evidence total to **98 responses**. These are response counts, not unique pages.

Sitemap files exposed 2,595 entries / 2,515 unique normalized locations, including one KML reference; those locations were not all fetched. See [URL inventory](discovery/url-inventory.md), [crawl summary](../references/current-site/crawl-summary.json), and [methodology](discovery/methodology.md).

## Confirmed Capabilities

**Confirmed:** approved first-party ownership of Storefront, backend/API, business logic, commerce data/model, and Admin. See [decision 0001](decisions/0001-first-party-ownership.md).

**Observed public capabilities:** category/brand browsing, product details/specifications, count variants, sale and availability signals, listing filters/sorting/pagination, Persian product search, editorial discovery, anonymous cart add/quantity update/removal and same-session persistence, empty checkout guard, populated checkout fields/order review/payment label, login/registration/OTP/password affordances, gated account/order entry, tracking form, empty wishlist/comparison, contact/trust/help pages. End-to-end transactions and authentication are not confirmed. See [capability map](business-capabilities.md).

## Page Types

Distinct types include homepage, shop, category/brand PLP, simple/variable PDP, product and generic search, empty/populated cart, checkout form, account/login gate, tracking, wishlist/comparison, blog landing/article/archive, informational/support, promotion, legacy home and test pages. A URL/query state is not automatically a separate template. See [page types](discovery/page-types.md) and [information architecture](discovery/information-architecture.md).

## Critical User Flows

Observed navigation connects homepage/category/brand/search/article to PDP. One eligible product was added to an isolated anonymous cart, changed from one to two units, retained on reload, and reviewed on the checkout page. The line was removed and an empty cart verified. No checkout submission, order or payment occurred. Account/order URLs reach a login gate. Future Admin flows are derived requirements, not observations of an existing private interface. See [business flows](discovery/business-flows.md).

## Catalog Characteristics

Products can belong to several categories while showing one breadcrumb trail. Specification fields mix narrative warnings/instructions with structured attributes. A count-variable product exposes 30/60 options with distinct prices and availability; parent SKU displays unknown. Public unpriced products must not be equated with zero-price or out-of-stock. Toman UI amounts and tenfold IRR structured offers reconcile in samples; authoritative storage and gateway units remain unknown. See [catalog](discovery/catalog-current-state.md) and [PDP analysis](discovery/product-detail-current-state.md).

## Search

The actual header form uses `s` plus `post_type=product`. Product query tests show 634 vitamin results and 183 calcium results, with equal counts and first-page ordering for tested Arabic/Persian character pairs. A single-character typo and a deliberately unmatched string return no products. Empty product query returns the full 1,754-result listing. Generic search without the product selector mixes articles/products; autocomplete remains unverified. See [search](discovery/search-current-state.md).

## Cart / Checkout

Anonymous cart returns an empty-state 200/noindex response; empty checkout redirects to cart. In the [temporary cart session](../references/current-site/cart-session/README.md), the sampled sale item cost 158,300 Toman; quantity two produced a 316,600 Toman subtotal/total, retained on reload. Checkout exposed billing/contact/address fields, optional account and alternate-shipping controls, review totals, coupon affordances, and the public label “پرداخت امن زیبال”. Delivery options required a completed address, which was not entered. Quantity zero removed the line and cleanup was verified. Price-change/stock-race handling, persistence beyond this session, shipping/tax calculation, coupon validation, final guest eligibility, payment operation, order creation, retry and refund behavior remain unknown. See [cart](discovery/cart-current-state.md) and [checkout](discovery/checkout-current-state.md).

## Customer

Source exposes password/OTP/registration/recovery controls. Account/order routes are gated and their redirect chain includes an HTTP intermediate hop. No session lifecycle, successful login, customer profile/address, or order history was inspected. Public tracking asks order ID and billing email but was not submitted. See [customer](discovery/customer-current-state.md).

## SEO

Highest-priority findings: variable-offer date `1406-10-10` needs calendar validation; a sitemap-listed article category returns 404; an indexable test page and placeholder FAQ answers exist. Additional findings include duplicate sitemap locations, noindex utilities/redirects in the sitemap, indexable facets, overlapping legacy/editorial entry points, and template metadata/heading gaps. Canonical HTTPS/non-www and sampled slash redirects otherwise work. No traffic loss or Google indexing outcome is established. See [technical SEO](seo/current-state.md) and [preservation candidates](seo/url-preservation-candidates.md).

## Third-Party Integrations

Public source references include eNAMAD, reCAPTCHA, Google Fonts, unpkg, and Gravatar; populated checkout displays a Zibal payment label. That label does not verify gateway operation, merchant contract or settlement behavior. WordPress/WooCommerce-style output, Digits paths, and Elementor generator text describe current public software markers only. No active analytics, SMS, hosting, storage, CDN, or monitoring provider was confirmed. The prohibited off-the-shelf platforms remain excluded from future system-of-record proposals. See [services](discovery/third-party-services.md).

## First-Party Admin Requirements

Proposed operations cover product lifecycle/options, media, taxonomy/brands/attributes, audited pricing and stock movements, customer/order lookup, controlled state changes, SEO/content publishing, staff RBAC and audit history. Bulk operations, reconciliation, moderation and merchandising have explicit proposed priorities. See [Admin requirements](requirements/admin-requirements.md).

## Key Risks

The source offers an incomplete picture of transaction rules; treating UI omissions as business policy would be unsafe. Money/calendar conventions, stable identity, inventory/expiry scope, health-content review, and legacy URL value need business evidence. Existing FAQ placeholders cannot define shipping/returns/payment rules. No future visual implementation can be validated yet.

## Unknowns

Material questions cover permitted commerce classes/seller scope, SKU identity, authoritative stock and reservation policy, money/tax/rounding, payment and refund contracts, delivery/returns, guest checkout/customer migration, staff permissions, valuable URLs, content approval, traffic/recovery/retention targets and data access. See the [question register](requirements/open-questions.md).

## Constraints for Future Architecture

No stack has been selected. Keep first-party domain/data/API/Admin ownership; do not adopt the excluded commerce/CMS cores. Evaluate boundaries using the [conceptual domain map](discovery/domain-map.md), explicit functional/non-functional requirements and [traceability](requirements/traceability.md). Avoid unnecessary distribution; do not treat the map as service/deployment design. Complete business confirmations before committing dependent choices.

## Design Status

**Approved final UI/UX design assets are not currently present in the repository. Therefore detailed future visual implementation cannot yet be validated against final designs.**

Current-site extracts are reference evidence, not approved future designs. Browser initialization reported no connected browser, so responsive rendering/screenshots, autocomplete and other client-side interactions are also unavailable. These limitations remain visible rather than being replaced with invented designs or workflows.

Next phase: **02 — Technology Stack, Software Architecture & ADRs**, subject to explicit authorization and the decision gates in the question register.
