# Storefront Product Recommendations

Date: 2026-10-05

Status: **Implemented for SF-BL-030 related/similar-product scope**.

## Decision

The first recommendation capability is intentionally **deterministic related-product discovery**, not collaborative filtering and not frequently-bought-together.

The server selects up to eight active products with active public routes using this precedence:

1. Products assigned to the current Product's primary Category.
2. If fewer than eight are available, active Products from the same Brand fill the remaining positions.
3. The current Product and already-selected candidates are excluded.
4. Each source is ordered deterministically by `updated_at DESC, id DESC`.

The response records `strategyVersion=related-v1` and a `basis` of `category`, `brand`, `category_and_brand`, or `none`.

## Why

This strategy is backed by authoritative Catalog relationships that already exist. It does not pretend that recency is popularity and it does not fabricate "customers also bought" behavior without trustworthy order-line evidence.

Frequently-bought-together remains deferred until historical/live paid-order data is sufficiently complete and a separate Product/Business rule defines the qualifying signal/window.

## Commerce correctness

Recommendation selection only chooses candidate Product identities. Every rendered ProductCard is hydrated through the same authoritative Storefront fact pipeline used elsewhere for:

- active Product state;
- active public route;
- current SKU state;
- current Pricing;
- current Promotion;
- current Inventory availability;
- current Brand and Media.

Recommendation ranking never overrides price, stock, cart eligibility or canonical Product destination.

## Storefront UX

PDP renders a bounded **محصولات مرتبط** section only when recommendation items exist. It reuses the canonical ProductCard and shared Cart state, and exposes recommendation strategy/basis only as non-promotional data attributes for diagnostics/analytics. No popularity, medical, trust or sales claim is inferred from category/brand similarity.

## Contract

`ProductPage.recommendations` is an additive field using `RelatedProductRecommendations`:

- `strategyVersion: related-v1`
- `basis: category | brand | category_and_brand | none`
- `items: ProductCard[]`, max 8

The field is additive/optional in the public schema for compatibility with older generated consumers; the current API always emits it for successful PDP reads.

## Validation

- API/Storefront typecheck: required.
- Generated OpenAPI/contracts drift check: required.
- Storefront PDP regression includes recommendation rendering/provenance and explicitly rejects fabricated popularity copy.
- Product integration coverage asserts the current Product is never returned in its own recommendations.
- Full API lint currently has a pre-existing unrelated lint error in `modules/feature-flags/application.ts`; this slice must use targeted lint for changed API files and must not silently claim an all-API lint PASS until that baseline issue is fixed.
