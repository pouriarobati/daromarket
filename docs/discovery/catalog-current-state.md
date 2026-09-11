# Catalog current state

Evidence: seven distinct PDPs [E052](../../references/current-site/captures/E052.json)–[E058](../../references/current-site/captures/E058.json), six primary category samples E032–E036/E059, and brand archives E037/E038. These are public data observations, not a database schema inspection.

| Concept | Observed evidence | Limits / confidence | Future recommendation |
| --- | --- | --- | --- |
| Product | Named detail pages with media, category assignments, specifications, and SEO data | Observed; no backend identifiers beyond public markup | Stable product identity independent of URL |
| Variant / SKU | E058 exposes 30/60-count options, `attribute_pa_number`, ProductGroup/hasVariant, and separate offers | Observed source; selection behavior not executed; parent SKU displays unknown | Separate product and sellable option identity; do not synthesize missing SKUs from labels |
| Brand | Homepage brand tiles and two functioning brand archives; names also in titles | Observed; dedicated brand relation not consistently visible on PDP | Manage brand as a reusable relationship, validated during data discovery |
| Category | Nested paths/breadcrumbs and multiple assignments per product | Observed; complete taxonomy semantics unvalidated | Preserve hierarchy and multiple memberships; distinguish primary breadcrumb choice |
| Attributes/specifications | Usage, warnings, characteristics, origin, and count fields in tables | Observed; some are long text, some controlled options | Distinguish reusable definitions, long-form content, and variant dimensions |
| Media | PNG/JPG/WebP product-image and thumbnail references; image dimensions vary | Observed source URLs; distinct gallery counts and loading/zoom/reorder behavior unverified | Ordered media, primary image, alt text, and optional variant association |
| Pricing | Toman display; offers encode IRR amounts at ten times the observed Toman amount | Observed sample conversion; authoritative storage/gateway units unknown | Explicit units and deterministic conversion/rounding |
| Discounts | E053: original 175,900 versus selling 158,300 Toman; E054 is discounted but unavailable | Observed; scheduling/stacking/coupons unknown | Store justified comparison and selling amounts, eligibility and history |
| Availability/inventory | E052/E053 show purchase forms and InStock offers; E054/E056/E057 say unavailable and omit purchase form | Observed sellability signals, not inventory counts or reservation proof | Separate availability, quantity, reservation, and publication status |
| Publication status | Public unpriced E055 has content, no main price, no add form, and no Offer object | Observed; draft/archive policy cannot be inferred | Explicit non-sale/draft/published/archive policy with validated fields |
| Related products/reviews | Related blocks and review headings/forms on PDPs | Observed affordances; moderation/auth/recommendation logic unknown | First-party moderation/merchandising requirements subject to scope approval |

**Important distinction:** count variants in E058 are options on one product. Strength-specific iron-drop URLs visible on the homepage are separate public products; it would be an unsupported inference to merge all similarly named products into variants.

The shop reports 1,754 results and in-stock filter 499 at capture time (E025/E062). These counts do not establish stock accuracy or total internal catalog records. Product sitemaps contain overlapping URLs; see [SEO](../seo/current-state.md).

Pharmacy-oriented content includes usage/warning fields. Their accuracy, approval process, prescription restrictions, batch/expiry tracking, and recall requirements are **Unknown / Requires Business Confirmation**. No medical claims were validated in this audit. See Q-COM-01, Q-CAT-01/02, Q-INV-01/02, Q-PRI-01.
