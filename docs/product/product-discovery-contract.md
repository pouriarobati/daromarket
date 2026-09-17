# Product Discovery and ProductCard contract

Version 1.1, 2026-09-17, corrected by the [human money/ownership review](../implementation/phase-06d0-correction.original.txt). Phase 06D.0: **Complete (PASS)**. **Data contract: PASS. Storefront money-presentation utility: GAP. Phase 06D implementation readiness: PASS**, with the bounded utility prerequisite mandatory before price presentation acceptance. The [original request](../implementation/phase-06d0-request.original.txt) and correction authorize documentation only. No ProductCard, formatter or runtime change is made here; separate 06D implementation authorization remains required.

## Authority and inspected evidence

Apply approved ADRs, Phase 03/03.5 decisions, Catalog/SKU, Pricing, Inventory, Media, validated Phase 05 behavior, canonical 06A design, implemented 06B foundations, accepted 06C shell, then new 06D.0 choices, in that order. Historical redesign technology recommendations confer no authority.

| Evidence | Classification and finding |
| --- | --- |
| [ADRs](../decisions/README.md), especially 0002/0009/0010/0011/0012/0013 | Confirmed: owner interfaces, generated REST contracts, authoritative hydration, no mutable shared cache, ready media |
| [03.5 closure](../requirements/phase-03-5-decision-closure.md), [Catalog](../domain/catalog.md), [taxonomy](../domain/taxonomy.md) | Confirmed: distinct Product/SKU, optional Brand, zero-stock publication, separate sale eligibility |
| [Money](../contracts/money.md), [Pricing](../domain/pricing.md), [Inventory](../domain/inventory.md), [Media](../domain/media.md), [Search](../contracts/search.md) | Confirmed: independent authorities and no frontend commercial calculation |
| [OpenAPI](../../packages/api-contracts/openapi.json), [generated types](../../packages/api-contracts/src/generated.ts) | Observed: ProductCard, OfferView, MediaView, ProductPage and CategoryPage are executable contracts |
| [Storefront workflow](../../apps/api/src/workflows/storefront.ts), [category query](../../apps/api/src/modules/catalog/reads.ts) | Observed: current category membership/count/order and batched owner composition; card offer selection is backend-owned |
| [Pricing read](../../apps/api/src/modules/pricing/application.ts), [Inventory read](../../apps/api/src/modules/inventory/application.ts), [media references](../../apps/api/src/modules/catalog/media.ts) | Observed: current price period, availability bucket and primary-first media order |
| [Current renderer](../../apps/storefront/src/CommerceDocument.tsx), [05 validation](../testing/phase-05-validation.md), [05 operations](../implementation/phase-05-operations.md) | Observed source plus preserved runtime evidence: exact IRR, real links, zero-stock discovery, simple SKU; no new runtime test claim |
| [Card spec](../design/product-card-spec.md), [components](../design/canonical-component-spec.md), [tokens](../design/canonical-design-tokens.md), [responsive](../design/responsive-contract.md), [accessibility](../design/accessibility-review.md), [SEO](../design/seo-design-review.md) | Canonical presentation input; new exact visual values remain recommendations, not recovered pixels |
| [06B validation](../testing/phase-06b-validation.md), [06C closure](../testing/phase-06c-validation.md#phase-06c1-scope-closure) | Preserved foundation/supported-shell acceptance; unrelated feature deferrals remain separate |

The broader [Storefront API design document](../api/storefront/catalog.md) includes future operations. Actual public OpenAPI exposes only route, navigation, product detail and category page reads. No executable generic product listing, Home collection, public Search or Brand page endpoint is assumed.

## Purpose, states and input

ProductCard presents one authoritative discovery item so a visitor can identify a Product and open its canonical PDP. It formats and arranges facts; it never resolves offers, publication, inventory, ranking, medical suitability or promotions.

Product lifecycle states are `draft`, `published`, `unpublished`, `archived`. Only published Products enter public category results. SKU states `enabled`, `disabled`, `archived` are separate; the workflow considers enabled SKUs. Sale eligibility is independently `pending_review`, `approved`, `restricted`, `rejected`. None is a public certification badge. Published, priced, available, sale-approved and purchasable are distinct dimensions. Current OfferView fixes `purchasable=false`, `priceBasis=base_sellable`, `taxStatus=not_calculated`, `consumerPayable=null`, even when eligibility is approved and stock is positive.

Minimum domain input is the existing purpose-specific `components['schemas']['ProductCard']`, obtained through `@daromarket/api-client`, equivalently `components['schemas']['CategoryPage']['items'][number]`. It already contains exactly `id`, `title`, `path`, `media`, `brand`, `offer`; the last three are nullable. Reuse that generated type rather than copying an interface or passing ProductAdmin/ProductPage/domain entities. Heading level and image loading priority may be presentation props; they are not domain fields. Retain the whole offer's semantics when rendering its fields; do not create a frontend price/stock model.

No per-card API request, detail-fetch waterfall, database import or client rehydration of commercial facts. The category response and its `evaluatedAt` are request-local; the API uses a repeatable-read transaction. The page owns count, order, pagination, metadata and aggregate failures.

## Field ownership matrix

Required means semantic presentation need, not a proposal to change JSON required/nullability. All six ProductCard keys are currently required by schema.

| Field / actual DTO path | Source domain | UI may derive? | Required? | Fallback / disposition |
| --- | --- | --- | --- | --- |
| Product ID `id` | Catalog Product | No | Internal key | No fabricated key; invalid identity is a contract error |
| Product slug data | Catalog Product identity | No | Authoritative routing input; not separately exposed in card DTO | Do not add a field or derive slug from title |
| Canonical destination `path` | Routing/SEO policy applied to authoritative Catalog identity/slug | No URL construction policy in card | Yes | Consume supplied canonical PDP path, never `/products/` + ID/title |
| Product title `title` | Catalog Product | No rewriting | Yes | Invalid/blank identity fails the page; no “unnamed product” |
| Brand `brand.id`, `brand.name` | Catalog taxonomy Brand and Product relation | No title parsing | Optional | Null omits row; no “unknown Brand”, manufacturer substitution or invented Brand link |
| Primary `media` | Catalog primary relation; Media ready manifest | Only select supported derivatives | Required at publish; nullable read | Reserved neutral missing-image state and data-quality report if unexpectedly absent |
| SKU `offer.skuId` | Catalog SKU, selected by backend composition | No | Offer association, internal | No visible code/ID or SKU selector; SKU code absent from card DTO |
| Current price `offer.selling` | Pricing | Exact display formatting only | Price slot; value nullable | `قیمت در دسترس نیست`, never zero/free |
| Comparison `offer.comparison` | Pricing, same offer | Validate/suppress; no commercial math | Optional | Absent/equal/invalid suppressed; see comparison rules |
| Discount amount / percent | No current authoritative field | No | Not required | Absent; future Pricing/Promotion contract |
| Availability `offer.availability` | Inventory bucket for selected SKU | Label mapping only | Visible status slot | Unknown for null offer; outage remains page failure |
| Eligibility / purchase flags | Catalog eligibility + API composition | No | Internal constraints | No approval badge, purchase action or final charge |
| Badge | Owning domain required | No inferred badge | Optional | Only availability status now; other labels absent |
| Rating / review count | Future Reviews authority | No | Future | Absent; no stars or review schema |
| Campaign | Future Promotion/merchandising authority | No | Future | Absent |
| Category | CategoryPage `category`, `breadcrumb` | No | Page context | No per-card category breadcrumb; no invented Product category field |
| Publication | Catalog server filter; not a card field | No | Upstream public admission | Do not add client status boolean or confuse with eligibility |

## Canonical URL ownership

Catalog owns Product identity and slug data. Routing/SEO policy determines the canonical public URL from authoritative Product identity/slug under the approved URL architecture; it does not independently own or mutate Catalog identity. ProductCard consumes the canonical PDP destination exposed through the approved routing contract, currently `path`, with no duplicated URL policy. Current [RouteClaim storage and ChangeSlug workflow](../domain/seo.md) remain unchanged: this ownership clarification does not move persistence, add a Product column, change capabilities or replace guarded route/history/redirect coordination. The listing DTO's lack of a separate slug field is not a data gap.

## Canonical hierarchy and action

One canonical card, identical business information and DOM order at every width:

1. Reserved square primary image.
2. Optional small Brand line, then full Product title as the strongest identity and heading. This retains the 06A Brand-before-title order; title remains visually dominant.
3. Optional neutral labelled comparison amount, then prominent labelled current base price. No discount badge.
4. Availability text independently of price, followed by a concise restriction explanation only when applicable.
5. The image/title destination is the action; no extra CTA button or repeated “view” link is needed.

Use one real `<a href={path}>` containing image and full title, with optional noninteractive Brand in the same identity group if needed to preserve order. The accessible destination name is the full title; decorative linked image has empty alt and Brand must not unnecessarily repeat the name. Price/status remain outside that anchor. Heading normally h2 under category H1; a future separately authorized H2 collection uses h3. No nested anchors/buttons, article click handler, JS-only destination or disabled zero-stock link. Brand is plain text.

No Add to Cart, Buy Now, quantity, wishlist, compare, quick view or placeholder action. No visible SKU, long description, ingredients, parsed form/count, health claims or per-card breadcrumbs. Retain the existing PDP purchase-disabled explanation. In a card whose offer has non-approved eligibility, use neutral `خرید این محصول فعال نیست` without exposing raw issue codes or private review reasons; do not equate it with stock. Approved eligibility still supplies no purchase action. No carousel, horizontal, featured, compact, Home, Search or promotion variants in 06D.

## Availability and zero stock

| Authoritative situation | Public enum / exact text | Consequence |
| --- | --- | --- |
| Selected SKU Available > 0 | `available` → `موجود` | Inventory fact only, never a promise of sale or delivery |
| Selected SKU Available = 0 | `unavailable` → `ناموجود` | Retain card, full-color media, valid price and PDP anchor |
| Missing Inventory account / no applicable active-location result | `unknown` → `موجودی نامشخص` | No assumed balance or sale |
| `offer=null` | `موجودی نامشخص` | No selected offer fact; do not infer unavailable |
| Invalid/missing enum in non-null offer | `موجودی نامشخص` plus safe diagnostic | Contract violation, not normal null state |
| API/DB query fails | Existing page failure, normally no-store 503 for dependency outage | Never render a successful grid of unknown-stock or stale cards |

Inventory computes `Available = OnHand - Reserved` in PostgreSQL; no UI quantity arithmetic or public raw balances. Current model permits no negative availability. Inventory uses the active logical location and maps positive quantity to available; the workflow maps missing balances to unknown.

**Zero-stock decision:** published zero-stock Products remain included wherever the current category query includes them, with unchanged API order/count/pagination. No frontend hide, dim, reorder, stock-first sorting or alternate offer selection. A price can remain valid when stock is zero; an absent price does not mean zero stock. Render availability even when price is missing. No “only 2 left”, selling-fast or low-stock thresholds.

The card's bucket describes the **backend-selected offer**, not an OR across every SKU. Current production scope is simple SKU. Backend selection orders enabled-SKU offers by valid selling price ascending, null prices last, then SKU ID; it is independent of stock/eligibility. The component must not reproduce this algorithm or claim all variants are unavailable. Advanced variants/price ranges require their own contract before expanding this scope.

## Price and comparison

**Canonical money flow: authoritative Pricing IRR → approved shared/presentation money boundary → Toman → Persian-formatted Storefront presentation.** Persisted/commercial Money and API/domain amounts remain exact IRR (`offer.selling.minor`, `currency=IRR`, `unit=rial`, `scale=0`). ProductCard's normal user-facing currency is **Toman**, with explicit `تومان`, Persian digits, locale grouping (U+066C) and bidi-safe amount/unit presentation. For example authoritative `12350` IRR becomes `۱٬۲۳۵ تومان`. Do not display user-facing `ریال` as a ProductCard workaround. Admin user-facing money is also Toman where applicable under the same Money contract; this phase makes no Admin changes.

**Base-price terminology is evidenced, not invented.** [Pricing](../domain/pricing.md) explicitly defines base/sellable unit pricing and current OfferView exposes `priceBasis=base_sellable`, `taxStatus=not_calculated`, `consumerPayable=null`. Therefore `قیمت پایه: <Toman amount> تومان` remains valid for that exact basis. It labels the basis of `offer.selling`; it does not invent a separate BasePrice field, list price or final tax-inclusive payable amount. Never apply this label to a different/unknown price basis; such an offer violates the current contract and uses the safe error rule below. The basis must be checked before display, not inferred from UI copy.

Canonical paid prices are positive decimal strings within numeric(38,0) and multiples of 10 IRR. Generic Money zero is legal for other purposes, but zero paid selling price is not a free-sale capability. Zero, negative, fractional, oversized, nondecimal, wrong-unit/currency/scale or nonquantized paid values are invalid presentation inputs: suppress price/comparison, show unavailable-price text, report the violation. Do not repair invalid values by rounding or relabelling.

**IMPLEMENTATION PREREQUISITE / SHARED PRESENTATION UTILITY GAP (P1):** existing `formatToman` lives in [backend Pricing](../../apps/api/src/modules/pricing/money.ts), outside allowed Storefront imports. Phase 06D must provide the smallest type-safe, centralized presentation utility consistent with the [existing module boundaries](../architecture/module-boundaries.md) and [Money contract](../contracts/money.md), before accepting ProductCard prices. This is an implementation task within 06D, not a new currency decision or missing API data. No formatter is implemented in 06D.0.

The existing architecture permits a pure app-local presentation utility shared by Storefront renderers, consuming generated Money types through the allowed first-party API client/types. This provides a bounded route without a new workspace or domain import. Inspect reuse/extraction options during 06D and justify actual placement; this contract selects no new package or extra dependency and does not repurpose api-contracts/tooling as runtime business owners. Cross-app reuse, if justified, must use existing allowed public boundaries rather than importing backend or another app's source.

The utility must implement only the already-approved exact conversion: **1 Toman = 10 IRR**, losslessly, with integer/string arithmetic and up to one fractional toman digit for generic Money. Already quantized positive paid prices yield whole toman. No floating-point money math, Number/parseFloat conversion, ProductCard-specific division, input-price normalization, duplicated rounding policy, truncation, tax calculation or final-payable claim. Pricing's `consumer-price-v1` HALF_UP quantization remains once-only in Pricing, never in the display helper. Validate inputs before formatting; all Storefront monetary renderers in scope use the single presentation boundary.

Future boundary tests must cover exact conversion/localization, `12350` IRR → `۱٬۲۳۵ تومان`, generic `1234` IRR → `۱۲۳٫۴ تومان` without rounding, the existing M35-19 large exact value beyond Number safety, repeated formatting without mutation, invalid tuple/grammar/overflow, and generic zero Money versus invalid zero sellable-price handling. These are required 06D tests, not tests run now. **P1 must be resolved before ProductCard price acceptance; IRR display cannot bypass it.** If implementation discovers that exact centralization requires an unresolved architectural decision, readiness becomes FAIL until that decision is resolved.

**Discount status: LIMITED — comparison fact only.** When both authoritative IRR amounts are valid in the same canonical tuple and comparison is strictly greater, format both through the same approved money boundary; show `قیمت مقایسه‌ای: <Toman amount> تومان` as secondary text, then the current base/selling amount in Toman. This is not “previous price”, MSRP, campaign, reduced-price history or a promotional claim. Do not strike it through or automatically label it discount, sale, special offer or savings: current data does not establish those meanings. A future approved prior/list-price contract must explicitly define that meaning before an OriginalPrice/strikethrough treatment; visual deletion alone is never an accessible explanation.

| Price situation | Exact rule |
| --- | --- |
| `offer=null` or `selling=null` | Price unavailable; suppress comparison; keep supplied valid availability independent |
| Comparison absent | Current price only |
| Comparison equals current | Current price only; equality is valid upstream, no discount |
| Comparison lower than current | Omit comparison and any discount treatment; keep independently valid current price; report inconsistent comparison |
| Comparison invalid or wrong unit | Same suppression/reporting; never convert foreign units to make it fit |
| Current price invalid, including zero | No commercial amounts; price unavailable plus diagnostic; keep independently valid inventory |
| Unknown priceBasis / contradictory payable or purchase contract | Suppress commercial price presentation and report response contract error; never reinterpret as final price |

Discount amount, percentage and generic `تخفیف` badge are **DEFERRED**. No percentage formula or rounding policy is approved here, and no current backend percentage exists. Future Pricing/Promotion owners must supply or approve an explicit shared computation/claim contract covering denominator zero, units, validity periods, consistency and rounding. An arithmetic difference alone cannot create campaign authority.

## Badge taxonomy and merchandising

| Candidate | Classification | Meaning, owner, source and administration |
| --- | --- | --- |
| Available / unavailable / unknown | SUPPORTED NOW, as one status line | Inventory enum above; system-derived each response, never manually set as a badge; authorized Inventory balance create/adjust exists in Admin/API; next request reflects changes, no marketing expiry/TTL |
| Discount | DEFERRED | Comparison fact is limited as above; no promotional badge owner field or approved claim/workflow |
| New | DEFERRED | No event/window rule; createdAt, publishedAt, SKU creation, first stock and first commercial availability are different. Catalog events alone do not choose a window or badge |
| Bestseller | DEFERRED | Future commercial analytics/merchandising needs eligible order-line basis, paid/completed definition, refunds/cancellations, period, scope and ties; no current implementation |
| Popular | DEFERRED | Future Analytics/merchandising needs governed behavioral evidence, abuse/privacy rules, window and minimum evidence; page views alone or arbitrary ordering cannot establish it |
| Featured | DEFERRED | No authoritative field or Admin curation workflow; future first-party merchandising/content relation, never an ad hoc Product `isFeatured` |
| Recommended | DEFERRED | Editorial, behavioral and commercial authority differ; no current recommendation contract or Admin workflow |
| Special Offer | DEFERRED | Future Promotion meaning, eligibility and validity period required; not comparison arithmetic |
| Campaign | DEFERRED | Future Promotion assignment and approved content/expiry/revocation workflow required |
| Exclusive | DEFERRED | Future commercial scope/evidence and expiry required; no current authoritative claim |
| Limited stock / urgency | PROHIBITED WITHOUT NEW CONTRACT | Raw counts/thresholds/urgency have no approved public policy; no frontend inference |
| Medical approval, efficacy or suitability badge | PROHIBITED WITHOUT NEW CONTRACT | Eligibility is not clinical evidence; governed content approval would be required |

No allowed merchandising badge needs a guessed expiry or setter because none is enabled. Optional badge absence collapses cleanly. For future badges require named owner, authoritative field/event, definition, setter capability, audit, valid-from/until/timezone, revocation/expiry and response freshness before enabling the UI. Do not create boolean fields for visual convenience.

## Ordering, relationships, Admin and analytics

**Observed current backend fallback ordering:** `updated_at DESC, id DESC`, before paging, for published Products in the selected active category subtree. This is not New, popularity, merchandising or SEO-priority ranking, and is **not business-approved category ranking**. ProductCard and CSS preserve the supplied sequence without attaching semantic meaning. API count/pagination must not be recalculated over rendered cards. Future Category/Search/Merchandising ordering is owned by the appropriate query/discovery contract, not this component or an inferred meaning of modification time.

Future Search owns retrieval ranking/candidate IDs, with current owner hydration before commercial filtering/count/paging; no frontend rank, projected price/stock or new lag contract. Future Home curation belongs to a first-party merchandising/content query. Future Bestseller ordering belongs to an approved commercial analytics/merchandising query. Existing architecture does not select their weights, events, metrics or policies.

| Relationship | Readiness | Future definition boundary |
| --- | --- | --- |
| Related | DEFERRED | Catalog relationships/category/use metadata need an explicit relation/query; shared category alone does not authorize a new section |
| Alternative | DEFERRED | Product/commercial comparability and governed substitution rules; no inferred healthcare substitution or medical advice |
| Recommended | DEFERRED | Explicit editorial, behavioral or commercial authority, disclosure and data policy; never relabel Related as Recommended |

Admin currently manages Catalog/Brand, primary media, price and Inventory through authorized workflows. The [Admin renderer](../../apps/admin/src/CommerceApp.tsx) has no Featured/campaign/editorial recommendation/manual merchandising workflow. The price API permits comparison but the current price form writes selling only; comparison display can consume an authoritative API value without pretending that the form manages it. Future curation needs owner-managed collections/relationships, ordering, permissions/audit and scheduled expiration; campaign assignment needs Promotion validity; editorial recommendation needs approved content provenance. No Admin change or new owner module is created here.

Product impression, Product click, discovery source and position/rank are possible future analytics boundaries only. Visibility/dwell threshold, deduplication, consent/privacy/retention, attribution, event names/schema and capture method remain **Unknown / Deferred**. No trackers, event-name invention or hidden inference from current order. Analytics is never Pricing, Inventory or publication truth.

Use only factual catalog identity and supplied Brand on cards. No generated “treats”, “prevents”, “best for condition”, ingredient summary or recommendation from title/body. A concerning factual title remains a Catalog/content-governance issue; UI must not rewrite it into a stronger medical claim. This is a product content boundary, not legal or medical certification.

## Media, accessibility, SEO and responsive presentation

Use `media` supplied by the category DTO. Catalog orders primary first; the workflow chooses that ready MediaView. The card cannot independently choose gallery/variant images. Reserve **1:1**, `object-fit: contain`, intrinsic positive derivative width/height and canonical surface; preserve packaging. Use existing sanitized immutable WebP and JPEG/PNG fallback derivatives with width-based srcset and sizes matching the actual grid. No raw original, arbitrary remote proxy, new optimizer dependency, hover alternate, carousel or image JS is needed. Page composition selects at most its actual likely LCP image for eager/high priority; lazy-load later images, not essential text.

Missing/invalid media uses a same-size neutral `تصویر در دسترس نیست` placeholder, never stock photography. A failed image must keep geometry and a usable title destination; native failure/alt behavior must be safe without JS. Any enhanced error island later needs a justified narrow boundary. Unexpected missing manifest/media is reported as a data-quality issue; the fallback does not relax publication's primary-image requirement. Contextual alt comes from Catalog usage `media.alt`. When the image merely duplicates the enclosing title link, empty alt avoids repetition; separately informative images retain contextual alt. No medical/SEO keyword generation.

Collections use ul/li, each card an article with an appropriate heading. Full visible title supplies link name, no truncation/ellipsis, duplicate hidden title or excessive screen-reader repetition. Brand/mixed Latin values use bidi isolation as appropriate; preserve original Unicode/ZWNJ. Price reading order matches DOM: labelled comparison if valid, then labelled base price, then availability. Isolate numeric amounts with `bdi`/direction-safe spans without reversing digits; keep units understandable. No color-only status, per-card live region, automatic alert or animated badge. Use existing focus-visible tokens without clipping, at least 44 × 44 CSS px for the primary destination, readable contrast, forced-colors support and reduced motion.

Real canonical path/title anchors and SEO-important facts stay in initial SSR HTML with JavaScript disabled. No keyword stuffing, fabricated Offer/review JSON-LD, per-card canonical tag or client-only link. Page-level metadata/JSON-LD remain page/API owned and use the same current snapshot. Preserve zero-stock 200, nonpublic/missing 404, redirects, no-store dependency 503 and current canonical pagination.

| Band | Grid compatibility in 06D's current listing without sidebar |
| --- | --- |
| Compact <48rem | Two columns only if each >=9rem and content fits, otherwise one; 320px may be one |
| Medium 48rem–<64rem | Up to three columns |
| Wide 64rem–<80rem | Up to four columns |
| Large >=80rem | Up to five columns inside existing 80rem container |

Reuse [06B foundations](../implementation/phase-06b-ui-foundation.md); no new breakpoint or sidebar. Future 06E sidebar grids have three/four columns per canonical responsive contract. All bands may reduce columns for intrinsic content/text settings; never shrink fonts or hide commercial facts to force density. Full titles/Brand wrap, exact prices can wrap safely at grouping boundaries with every digit retained, status/explanation wraps without badge overlays, image ratio remains stable. No fixed text height or mobile carousel. Test 200% text, 320px reflow, boundary widths, mixed scripts and extreme Money later; no mobile/desktop business-rule fork.

## Missing data and quality handling

Presentation guards protect rendering; they do not become a second publication/Pricing/Inventory rules engine. Normal nullable states are distinct from violations. Reuse existing safe error/observability channels during implementation; no new telemetry platform or raw DTO logging. Report only safe diagnostic category, request correlation and necessary resource ID, never title/body/customer data or private reasons.

| Case | UI / boundary response | Classification / escalation |
| --- | --- | --- |
| Brand null | Omit row | Normal optional fallback, no error |
| Brand malformed/nonblank requirement violated | Omit row | Optional-data diagnostic and upstream correction |
| Media null, empty derivatives or invalid dimensions | Stable placeholder, title link retained | Unexpected publish/media quality violation; safe diagnostic, upstream repair; not permission to publish without primary |
| Image network/decode failure | Stable reserved fallback/native failure behavior | Delivery failure, not fabricated media; no blocking commerce request retry loop |
| Selling null after price expiry/no current price | Price unavailable, availability independent | Supported unpriced state; not free or hidden Product |
| Selling invalid/zero or inconsistent offer constants | Suppress amounts, show price unavailable | Structured safe diagnostic; upstream validation defect to fix separately |
| Comparison invalid/lower | Omit comparison, retain valid selling | Pricing inconsistency diagnostic, no discount claim |
| Inventory unknown / null offer | Unknown status | Supported uncertainty; no raw balance or fabricated zero |
| Inventory malformed | Unknown status, no stock claim | Contract diagnostic; actual owner outage must propagate page failure |
| ID/title/path missing, blank or unsafe | Fail page through existing error handling; no fabricated card/destination | Essential identity error; do not silently filter and falsify totals. Validate route safety without constructing a replacement |
| Unpublished Product unexpectedly discovered | Do not render/cache leaked data; fail affected response and report | Upstream public-admission incident. DTO deliberately lacks publication field; component cannot detect it independently or query Admin |
| Public read fails | Preserve existing structured error and page HTTP behavior | Not a successful empty/unknown catalog and no stale fallback |

## API sufficiency and recorded gaps

**DATA CONTRACT SUFFICIENT / PASS for simple-SKU category discovery.** Identity/path, authoritative current price in IRR (including legitimate unpriced state), availability and primary media are present and obtainable through existing architecture. Nullability is not evidence that a capability is absent. No category A API-data blocker was found. **Storefront money-presentation utility: GAP (P1)**, mandatory during 06D before accepting Toman price presentation. **Phase 06D implementation readiness: PASS** because exact conversion is already decided and a bounded architecture-compatible presentation utility is possible; this does not claim that the utility exists or is tested. Source/contract inspection and historical runtime evidence do not establish live catalog completeness or new runtime correctness.

| ID / class | Observed gap or limitation | Safe disposition / owner |
| --- | --- | --- |
| P1 — implementation prerequisite, not an API-data gap | No Storefront-safe shared Toman formatter; existing helper is backend-only | Implement the bounded type-safe exact presentation utility during 06D and test the Money boundary before accepting prices; no public IRR workaround, new currency decision or preselected workspace |
| B2 | Comparison semantics do not specify historical/list/promotion basis; no percentage/claim field | Neutral comparison only; Pricing/Promotion own later expansion |
| B3 | Public schemas permit blank title/path, empty derivative arrays/zero dimensions, and generic zero Money although owner writes/publication are stronger | Presentation guards above; upstream schema hardening is separate, no API edit now. Actual valid essential facts remain supplied |
| B4 | Current Price component returns early for absent selling, hiding a separately supplied availability | Record existing presentation defect; fix independent status rendering in separately authorized 06D extraction, no runtime fix in 06D.0 |
| B5 | Card media is nullable and exposes no primary flag | Existing guarded primary-first server composition suffices; placeholder/report unexpected absence, never pick a different image client-side |
| C1 | No New/Bestseller/Popular/Featured/campaign/recommendation fields, queries or Admin curation workflow | Omit until explicit owner semantics and authorized implementation |
| C2 | No rating/review, structured card form/count, relationship or analytics contract | Omit; future owners govern data and semantics |
| C3 | Advanced variants, Home collections and public Search endpoints are not implemented | Separate capability tasks; do not expand the simple-SKU card integration |

If later inspection proves any essential fact cannot be supplied safely, readiness becomes FAIL until its A-class owner gap is resolved. Marketing badges, Cart and Search are not essential blockers. No implementation agent may conceal an A gap with invented data.

## Handoff

[Decision matrix](product-discovery-decision-matrix.md) assesses every material decision through Product, Technology, Marketing/SEO and Sales. [DDR-0002](../decisions/design/0002-product-discovery-semantics.md) records alternatives/trade-offs. [Implementation plan](../implementation/design-implementation-plan.md#06d---product-discovery--productcard) limits the next phase to primitives and the existing real category listing; final PLP remains 06E. [Validation](../testing/phase-06d0-validation.md) records documentation checks only. Human review and separate 06D authorization remain outstanding; this contract does not start implementation.
