# Product detail current state

Observed sample: seven unique PDPs spanning supplements, sports nutrition, cosmetics, and mother/child; plus two count-variant URLs and one no-slash redirect check. This is HTML/metadata inspection, not rendered screenshot review.

| Evidence / product | Category coverage | Main display and state | Edge case |
| --- | --- | --- | --- |
| [E052](../../references/current-site/captures/E052.json) — Gernahair Premium, 30 capsules | Hair/skin/nails | 1,460,000 Toman; quantity and add-to-cart forms; InStock Offer | Simple purchasable product |
| [E053](../../references/current-site/captures/E053.json) — Ferrosomal 15 mg drops | Supplements → minerals → iron | 175,900 original, 158,300 selling Toman; InStock | Discounted product |
| [E054](../../references/current-site/captures/E054.json) — Doobis whey, 2270 g | Sports → protein → whey | 2,242,500 original, 2,230,000 selling; OutOfStock; no purchase form | Discount does not imply availability |
| [E055](../../references/current-site/captures/E055.json) — Hemozom Forte iron drops | Iron and several need/form categories | Main price empty; no purchase form; Product schema lacks Offer | Unpriced is not zero-priced or confirmed out-of-stock |
| [E056](../../references/current-site/captures/E056.json) — Evrin anti-acne | Cosmetics → skin/hair → face/body → anti-acne | 151,000 Toman; unavailable | Cosmetic with origin/use fields |
| [E057](../../references/current-site/captures/E057.json) — Children's SPF50 spray | Mother/child → skin care → sunscreen | 168,000 Toman; unavailable | Child-care product, WebP media |
| [E058](../../references/current-site/captures/E058.json) — Opti Woman | Supplements → women | 1,419,300–2,554,000 Toman range; count selector 30/60; parent SKU unknown | ProductGroup; variant-specific offers |
| [E075](../../references/current-site/captures/E075.json)/[E076](../../references/current-site/captures/E076.json) | Same Opti Woman product | Public variant query URLs return the parent template and parent canonical | Client-side selection/price update not executed |

## Template and behavior

**Observed:** `/product/{Persian-or-mixed-slug}/` responses expose an H1, breadcrumb trail, product-image references, descriptions/specification sections, review headings, and related-product links. Some titles include pack sizes and brand names; a separate brand field is not consistently present. Table fields include characteristics, instructions, warnings, country, and count, with inconsistent naming of instructions (`مقدارمصرف` versus `روش مصرف`).

**Observed:** purchasable simple products have quantity input with min=1 and step=1, plus submit controls; no explicit maximum was present on those sampled inputs. This is a form constraint, not verification of server-side validation. Available products have duplicated purchase markup in some responses, suggestive of alternate/sticky responsive presentation; its actual layout is **Inferred**, not observed.

**Observed:** E058's source offers mark 30-count OutOfStock at 14,193,000 IRR and 60-count InStock at 25,540,000 IRR. The HTML count options match those variants. Selecting an option and submitting it was not tested. Parent SKU text is `نامعلوم`; this does not prove no SKU exists internally.

**Observed:** trust/support claims include authenticity, fast delivery, secure payment, and support. They are site claims, not independently verified operational guarantees. Related cards link to other PDPs; recommendation logic is unknown. Review submission was not attempted.

## Metadata, media, and edge cases

Public PDP samples are index/follow with self-canonical parent URLs. E073 redirects a no-slash product URL to the slash form. Product structured data is present; variable E058 uses ProductGroup. Breadcrumbs are present as HTML, but no BreadcrumbList JSON-LD object was captured on these PDPs; other markup formats were not fully audited. Money amounts in the sampled UI and schema reconcile at a tenfold ratio, while the source configuration is unknown. E058's variant `priceValidUntil` is `1406-10-10`, unlike simple offers using `2027-12-31`; see SEO-SD-001.

Media records include primary product and thumbnail references; JSON image arrays also include shared layout/related-product images, so their length must not be treated as gallery size. Image zoom, lazy-load correctness, mobile ordering, sticky controls, and responsive breakpoints are **Blocked / Unavailable** without a browser. Approved future designs remain unavailable.

All sampled PDPs have at least some descriptive attributes; a product with no attributes was not identified. A later isolated session verified successful add-to-cart for E053 and cart quantity changes/removal; variant selection, changed-price handling and availability refresh remain unverified. See [cart](cart-current-state.md) and [open questions](../requirements/open-questions.md).
