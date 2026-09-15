# Canonical PDP specification

**Recovered Requirement:** R01 §10/PDP-01–08 establishes identity, Brand, form/unit/count, current price/availability, media, trust and accountable health content. All layout/interaction choices below are **Current Recommendation**. Current [ProductPage](../../packages/api-contracts/openapi.json), [Catalog](../domain/catalog.md), [Money](../contracts/money.md) and [SEO](seo-design-review.md) remain authoritative.

## Information hierarchy and layout

Shell → breadcrumb → one Product-name H1 with optional Brand → primary gallery and Product-information region → key summary/current offer and purchase-state information → verified trust/service facts → specifications → governed content → optional related Products → footer.

At wide, H1/identity span the content region; gallery occupies inline-start and primary facts occupy inline-end in two equal columns. DOM order is identity, gallery, facts, then long content. Below wide they form one column in that same order, without CSS reordering. The first gallery image is followed immediately by the concise Product summary and price/status; long content never separates them. Full readable title, optional form/count and base-price label remain visible. No fixed-height information panel or price clipped by overflow.

## Region contract

| Region | Contents / interaction | Authoritative data and missing behavior |
| --- | --- | --- |
| Identity | Accurate H1, optional Brand, form/type, unit/count where supplied | product.title/brand; current shortDescription; advanced structured form/count not implemented. Omit missing optional fields, never derive health facts from title |
| Gallery | Reserved 1:1 contained primary image; ordered thumbnail buttons when multiple; optional explicit zoom dialog | media array of ready sanitized derivatives/alt/dimensions. No autoplay; keyboard buttons and text names identify image position. Missing/decode-failed image retains space and text fallback |
| Primary facts | Short supplied summary, optional structured identity/SKU where appropriate, current labelled base price/comparison, availability | Product/SKU and offer fields; IDs/code not reinterpreted as medical data. Simple SKU only; no synthetic variant selector |
| Purchase state | Current informational purchase-disabled explanation near price; links to relevant verified policy only | purchasable/eligibility/tax/issues safe fields; consumerPayable remains null in Phase 05; stock alone cannot authorize purchase. No Add-to-Cart/QuantitySelector implementation |
| Trust/services | Verified authenticity policy, storage guidance, shipping/returns policy, pharmacy/operator identity | Requires governed supplied facts/valid links. Single Daromarket merchant; no Seller model or marketplace selector. No assumed delivery time, return guarantee, certification or active payment promise |
| Specifications | Semantic dl for term/value; table for truly tabular quantities/units | Structured product/composition data when supported. Do not substitute null with zero or invent attributes; preserve supplied units |
| Governed content | Intended use, usage, warnings and composition with visible attribution | See governance below; current body is generic allowlisted content, not proof of review provenance |
| Related/alternatives | Small ProductCard grid with reason for relation and valid links | Future approved relationship/curation aggregate; R01 PDP-08 stocked related preference requires server implementation. Omit absent module; no nearest-name medical substitution |

## Gallery, content and mobile interaction — Recommendation

Primary image is eager/prioritized only when it is the actual critical image; later images are lazy with stable dimensions. Thumbnails are real labelled buttons with selected indication and visible focus, scrollable without hiding keyboard controls. Touch swipe may supplement buttons, never be the only method. Changing an image retains focus on its control. Zoom opens a named modal with close, keyboard focus containment/return and a contained high-resolution approved derivative; never expose raw upload URLs.

Long content uses labelled sections, headings and optional native details/summary for secondary material at all widths. Do not auto-convert tabs to accordions on resize. Important warnings remain visible near relevant information, not only in closed disclosures. All critical content is server HTML; progressive interaction does not fetch the first meaningful Product text after a click. Tables may have a labelled horizontal scroll region if genuinely two-dimensional; wrap other content normally.

There is no sticky purchase bar in the current slice. A future authorized purchase task may propose one only after Cart/Tax/eligibility contracts, safe-area/focus and single-action semantics are settled. Persistent shell navigation must not obscure Product facts or browser-zoom content.

## Health-content governance and truthful presentation

| Content type | Recovered presentation requirement | Current authority / gate |
| --- | --- | --- |
| Intended use / audience | Non-diagnostic wording and understandable scope | Approved owner text only; UI never advises suitability or treatment |
| Usage | Text grounded in approved label/leaflet/source | Show supplied source/version and approval status only when verified; never generate dosage |
| Contraindications/warnings | Applicable warnings, interactions, allergy/pregnancy considerations and appropriate referral in approved text | No inferred warnings or reassurance when missing; production health-content owner must resolve applicability |
| Ingredients/composition | Named ingredient, amount, unit and daily-value percentage if supplied | Table has caption/headers/units; no calculated daily percentage or medical interpretation |
| Accountability | Named reviewer/role, review/approval date, source and version; authorship where supplied | Requires actual provenance, not a fabricated pharmacist badge from sale eligibility or generic body text |
| Expiry/review | Source proposes review cadence and re-review on source change | Current production health policy Q-CON-01 remains gated; no new automatic expiry or publication blocker implemented |

Recovered mandatory pharmacist approval does not override DC35-10: no universal second-reviewer/maker-checker is added to V1 publication. The current body may remain visible as existing owner content, without a claim that it is clinically reviewed. Introducing a new governed health-content module or launching production health claims requires qualified content/legal decisions and structured provenance; if missing, omit the new module and record the production gate. Do not hide/remove existing valid body content merely because a new attribution component has no data. [Conflict register](design-conflicts.md) makes this distinction explicit.

## States, SEO and acceptance

Published zero-stock PDP stays informational and returns 200; unavailable and unknown remain distinct. Missing price means price unavailable, not free. Unpublished/nonexistent Product keeps real 404; critical API failure keeps no-store 503. Optional related block failure may omit that block, never replace authoritative facts with cached ones.

H1, summary/body, current price/status, Media and breadcrumb render server-side. Metadata and escaped Product/Breadcrumb JSON-LD use the same request-local current DTO; unresolved final payable never becomes an Offer. Canonical/aliases/selectedSkuId stay with current route/SEO contracts. No new variant paths, fake review ratings or medical schema claims.

06F verifies hierarchy, all commercial states, truthful optional-content omission, current body preservation, gallery keyboard/zoom focus, large exact Money, long Persian/Latin text, mobile navigation overlap, real 404/503 and UI/metadata/JSON-LD parity. No screenshot can substitute for these behavior checks.
