# Phase 06F — Production PDP

Date: 2026-09-22. Baseline: `8687259` (Phase 06E complete). Branch: `phase/06f-pdp`.

## Status

**PASS for the current informational one-SKU PDP scope.** The Product route now uses a dedicated production presentation layer while preserving the existing authoritative `ProductPage` request, route/canonical/status behavior and no-purchase boundary.

The current first slice is one-SKU and has no operational variant axis. `options` remains empty and `selectedSkuId` remains a route/API validation concern, not a reason to fabricate a selector. Cart, quantity, checkout, final consumer payable, related Products, verified trust/service claims and structured health-content provenance remain separate capability gates.

## Runtime changes

- Breadcrumb remains page-owned and server rendered.
- Product identity has one H1, optional nonblank Brand and supplied short description.
- The current one SKU renders exact authoritative base selling price through the existing 06D IRR→Toman presentation boundary.
- Missing/invalid/non-sellable selling money renders `قیمت در دسترس نیست`; availability remains independently visible.
- Comparison money renders only when valid and strictly greater than selling; no discount/savings interpretation is added.
- The purchase region states that online purchase is not active. No Add-to-Cart, quantity selector or synthetic eligibility action is rendered.

## Media and content

- Product media remains ordered as supplied. The first safe image is eager/high-priority; later images are lazy.
- Media derivatives are guarded for absolute HTTP(S) URLs, positive safe dimensions and supported image MIME types before rendering.
- Missing or malformed media renders a stable square text fallback. No raw upload URL, autoplay, carousel, thumbnail control or zoom dialog is invented.
- Existing allowlisted Product body content remains in server HTML with paragraph/list/heading semantics. Empty body fields are omitted rather than replaced.
- Existing body content is not relabelled as pharmacist-reviewed or clinically governed. No authenticity, shipping, return, certification, dosage or medical-suitability claim is fabricated.

## Architecture / ownership

Pricing remains canonical IRR and Inventory/Pricing/eligibility owners remain unchanged. The Storefront presentation reuses `formatSellableToman` and `parseIrrMoney`; no float conversion, new rounding rule or duplicate money utility exists.

The API remains the only source of Product identity, Brand, media, body, SKU offer, availability, breadcrumb, SEO and structured data. No Product/SKU database read, per-region request, frontend stock inference or local variant model was added.

The renderer rejects blank essential Product title and any ProductPage SKU shape outside the authorized one-SKU slice instead of selecting an arbitrary SKU.

## Responsive / accessibility / SEO

The PDP uses canonical tokens and the existing `64rem` breakpoint: one column below wide and two equal columns at wide. DOM order is identity → gallery → primary facts → long content; CSS does not reorder content.

Browser evidence covers 320, 390, 768, 1023, 1024 and 1280 CSS-pixel widths. The Product region has no horizontal overflow, keeps stable square media geometry and switches from one to two columns only at 64rem. A 320px / 200% text-spacing check preserves one-column reflow and exact-price wrapping.

Critical Product identity, summary, price/status, media fallback, body, breadcrumb and purchase-disabled explanation are server HTML. Metadata and escaped JSON-LD continue to come from the same request-local DTO. The Product canonical remains backend-provided; no Offer is invented while `consumerPayable` is null.

## Explicit exclusions / future gates

Interactive gallery thumbnails/zoom require separately justified interaction scope and real multi-image review. Variant selection requires an approved variant implementation. Trust/service modules require governed facts and links. Structured health content requires provenance/reviewer/source contracts. Related/alternative Products require an authoritative relationship/curation aggregate. Cart/quantity/checkout/payment remain outside this phase.

Manual screen-reader walkthrough, physical-device review, cross-engine approval, 400% zoom and human visual-baseline approval remain explicit limits.

## Verification

See [Phase 06F validation](../testing/phase-06f-validation.md). Acceptance includes Storefront lint/typecheck, 29 Node tests, production build, production gateway/browser checks with dedicated Phase 06F evidence, Product Discovery regression, workspace boundaries, dependency audit, the Phase 06F offline validator and `git diff --check`.
