# Phase 06D Product Discovery implementation

Date: 2026-09-19. Status: **Complete (PASS)** after scoped runtime/browser validation plus PR review corrections. Authority is the approved [Product Discovery contract](../product/product-discovery-contract.md), [decision matrix](../product/product-discovery-decision-matrix.md), [DDR-0002](../decisions/design/0002-product-discovery-semantics.md) and the Phase 06D implementation request. Baseline is merge commit `0465de8`; implementation is reviewed in PR #1 from `phase/06d-product-discovery`. No deployment or merge to `main` is part of this record.

## Money Presentation Boundary

Location: `apps/storefront/src/product-discovery/money.ts`. The boundary consumes the generated API `Money` type from `@daromarket/api-client`; it does not import backend Pricing code or duplicate Pricing normalization/rounding.

`parseIrrMoney` validates the canonical tuple, requires runtime JSON `minor` to remain a string, and then applies the numeric(38,0)-compatible non-negative decimal grammar. This rejects serializer regressions before regex coercion or bigint conversion. `formatTomanMoney` converts exact IRR to Toman with bigint/string arithmetic only: `1 Toman = 10 IRR`. Generic Money preserves one fractional Toman digit without rounding. `formatSellableToman` additionally requires a positive value quantized to 10 IRR, matching the approved paid-price contract.

Persian grouping/digits use `Intl.NumberFormat('fa-IR')`. Components supply the explicit `تومان` label and wrap numeric output in `bdi`. There is no public ProductCard IRR fallback, floating-point conversion, tax/payable calculation or new rounding policy.

## ProductCard Architecture

Location: `apps/storefront/src/product-discovery/ProductCard.tsx`; presentation styles are in `product-card.css`. The component is a pure server-compatible component with no `use client`, hooks or hydration requirement.

Input commerce data is exactly the generated `components['schemas']['ProductCard']`; the only non-domain inputs are the presentation-only `primary` image-loading hint and request-scoped `requestId` observability context. There is no duplicated frontend commerce view model, per-card request or offer-selection algorithm.

The component first validates that the untrusted card payload is an object, then validates essential `id`, nonblank title and a safe root-relative supplied path. Path validation rejects protocol-relative, backslash/control-character and URL-parser cross-origin forms before rendering the anchor. Invalid essential identity fails rather than fabricating a title, slug or destination. At the unvalidated JSON boundary, only schema `null` is treated as legitimate absence for nullable media/Brand/offer/Money fields; falsey non-null payloads remain contract violations. Detectable response-contract violations emit a structured server diagnostic containing only the fixed event/category, a bounded violation code, sanitized upstream request correlation and sanitized Product ID; raw Money, title, path and DTO payloads are never logged. The correlation value comes from the existing `X-Request-Id` response header returned by `api-client.request`, not from a card-local generated identifier.

## Field Ownership

Catalog owns Product identity/title and optional Brand relation. Routing/SEO supplies the canonical Product destination in `path`. Media supplies ready derivatives. Pricing supplies selling/comparison IRR and price basis. Inventory supplies the availability enum. ProductCard formats and arranges these facts only; it does not take ownership of any domain truth.

## ProductCard Hierarchy

The implemented DOM order is: contained square media/neutral placeholder; optional Brand; full Product title as h2 inside the single canonical Product anchor; optional neutral comparison text; labelled base/selling price; independent availability; and a neutral purchase-restriction explanation only when eligibility is not approved.

The image and title share one real anchor. The linked image uses empty alt to avoid duplicate announcement because the visible title names the same destination. Null media uses the reserved missing-image state. Non-null media is structurally validated before derivative iteration, including manifest identity, derivative-array shape, entry fields, positive safe-integer dimensions bounded to the Media compatibility limit of 10,000px per side, and approved MIME values. Any malformed entry — including a non-absolute/non-HTTP(S) derivative URL — or any zero/negative derivative dimension invalidates the supplied manifest for card presentation: the component emits `invalid-media` and uses the same stable `تصویر در دسترس نیست` geometry rather than salvaging remaining derivatives or throwing the Category render. Failed network media retains geometry and the usable title destination. Responsive image hints use descending `min-width` conditions so source-size transitions occur on the same inclusive side as the grid: 21rem/two columns, 48rem/three, 64rem/four and 80rem/five. The two-column threshold is derived from the compact geometry: two 9rem tracks plus the 1rem grid gap inside two 1rem container gutters. The five-column wide-screen source size is capped at 12.5rem to respect the 80rem container. Both the WebP `<source>` and same-MIME non-WebP `<img srcSet>` use that contract. The compact two-column source-size hint subtracts the canonical container gutters, grid gap, card padding and border. The one-column source-size hint subtracts the canonical container gutters, card padding and border; browser evidence confirms 320/321/335px DPR=2 remain one-column and select 640w, while 336/344/351/390/416px DPR=2 use two columns and select 320w. The 320px/DPR=2 case selects 640w, 768/1024px DPR=2 select 640w, and 1920px/DPR=2 remains capped at 640w instead of over-fetching 960/1280w derivatives.

## Availability

`available` maps to `موجود`, `unavailable` to `ناموجود`, and `unknown` or null offer to `موجودی نامشخص`. A malformed non-null availability value falls back to the unknown label and emits a safe contract diagnostic. Sale eligibility accepts only the generated `pending_review | approved | restricted | rejected` states; missing/unknown runtime values retain the conservative non-approved restriction UI and emit `invalid-sale-eligibility`. Availability is rendered independently of selling price. Zero-stock Products remain in the supplied collection, keep valid price and canonical PDP navigation, and are never hidden or reordered locally.

## Comparison Price

Commercial price presentation first requires the approved offer shape: `priceBasis=base_sellable`, `taxStatus=not_calculated`, `consumerPayable=null` and `purchasable=false`; an unexpected value suppresses price presentation and emits the safe contract diagnostic. `selling=null` and `comparison=null` are the only absent states: falsey non-null JSON payloads such as `0`, `false` or an empty string are passed through validation, suppressed and diagnosed rather than silently treated as missing. Comparison then renders only when selling is independently valid and the authoritative comparison tuple is valid and strictly greater than selling. Both amounts use the same Toman boundary. Equal comparison is omitted normally; lower or invalid comparison is omitted without suppressing an otherwise valid selling price and emits a pricing-consistency diagnostic.

The UI does not infer previous price, sale, discount, savings, percentage, campaign or special offer. There is no strikethrough or DiscountBadge.

## Server / Client Boundary

No new client component exists. ProductCard, Money formatting and category integration are server-compatible. CSS/platform behavior handles hover, focus, responsive layout, forced colors and image rendering.

## Category Integration

`CategoryContent` replaces the Phase 05 temporary article loop with a semantic `ul`/`li` collection and the canonical ProductCard. The catch-all route uses the existing `api-client.request` form for the final Product/Category read so the successful upstream `X-Request-Id` header is available; Category passes that request-scoped correlation through to ProductCard diagnostics. The response body, endpoint, item sequence, total, `pageInfo`, previous/next anchors, breadcrumb, H1, empty state, routing/query behavior and page-owned SEO remain unchanged.

The integration does not fetch additional Product data, calculate counts, select another SKU/offer or create local filtering/ranking. The first supplied item receives only the presentation loading-priority hint.

## Responsive and Design-System Reuse

The grid uses existing 48/64/80rem breakpoints and semantic spacing, color, border, radius, focus and typography tokens. Compact layout is one column at 320px and two columns when each track can remain at least 9rem; medium/wide/large ceilings are three/four/five columns. Important facts never disappear by viewport.

Browser evidence covers 320, 390, 767, 768, 1023, 1024, 1279, 1280 and 1440 CSS px; 320px plus 200% text and increased spacing reflows to one column without horizontal overflow. Selling/comparison numeric isolates permit safe wrapping for very large valid monetary strings without truncating or changing digits. ProductCard links rely on the canonical global focus treatment (`--focus-outer: 3px`, `--focus-separation: 2px`) rather than a local override; automated evidence confirms the ring in normal and forced-colors modes. Review screenshots are local ignored artifacts, not approved pixel baselines.

## Deferred Features

Phase 06D does not implement Cart, purchase controls, quantity, Wishlist, Compare, Quick View, Search, final PLP filters/sort/facets, Homepage collections, ratings/reviews, analytics, related/alternative/recommended Products, or New/Bestseller/Popular/Featured/Special Offer/Campaign/Exclusive semantics.

The observed backend order `updated_at DESC, id DESC` remains an implementation fallback only. The card preserves the received order and attaches no merchandising or SEO-ranking meaning to it.

## Phase 06E Dependencies

Phase 06E owns final PLP composition. It may reuse ProductCard and the bounded discovery grid, but must separately resolve any enabled sort/filter/facet/query/indexability behavior, PLP hierarchy and compact filter interaction. Existing public Search remains a separate capability gate.

PDP visual/commercial presentation remains Phase 06F. Its historical Phase 05 renderer is intentionally unchanged by 06D, including its user-facing IRR output; this is not a ProductCard fallback or a new money decision.

## Verification Summary

Storefront lint, strict typecheck, 20 Node tests and the Next production build pass. The dedicated Product Discovery browser harness passes nine viewport/boundary cases, compact DPR2 source selection, successful and failed media, no-JS facts/links, canonical normal/forced-colors keyboard focus, 200% text reflow and rendered text contrast. Existing Phase 06C shell browser regression and workspace boundary checks also pass.

No manifest, lockfile, dependency, API, backend, database, migration, Admin or domain-owner change was required. Manual screen-reader walkthrough, physical-device testing, cross-engine rendering and actual browser-chrome 400% zoom remain explicit human/device limitations rather than automated claims.
