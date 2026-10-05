# SF-BL-044 — Storefront Image Delivery Optimization

Status: Implemented.

## Current media pipeline

The existing Media domain already produces immutable responsive derivatives at bounded widths 320, 640, 960 and 1280 pixels without enlargement. Each source is encoded as WebP plus a JPEG or PNG fallback that matches the authoritative source type.

Versioned derivative URLs are served with:

`Cache-Control: public,max-age=31536000,immutable`

This preserves the current Media ownership model and allows browser/CDN caching without introducing a second image authority.

## Storefront changes

This slice consolidates Storefront responsive-image selection into one shared boundary used by Homepage media, ProductCard and PDP.

The shared renderer now:

- validates the complete MediaView/derivative shape before rendering;
- accepts only absolute HTTP(S) derivative URLs without embedded credentials;
- accepts only JPEG, PNG and WebP derivatives;
- enforces bounded positive integer dimensions;
- sorts candidates by intrinsic width;
- deduplicates duplicate-width candidates deterministically;
- uses the authoritative fallback family plus WebP source candidates;
- emits width-descriptor `srcset` and caller-owned `sizes`;
- reserves intrinsic width/height to avoid layout shift;
- keeps first/LCP-capable images eager with `fetchPriority=high`;
- keeps non-primary images lazy;
- uses `decoding=async`;
- preserves semantic alt ownership, with ProductCard intentionally using an empty alt because the enclosing Product link already carries the accessible product name.

ProductCard and PDP no longer maintain separate candidate-building implementations, reducing drift between merchandising, PLP/Search and detail-page image behavior.

## Scope boundaries

This slice does not:

- change Media database ownership;
- proxy third-party media through a new service;
- invent AVIF support that the current derivative contract does not produce;
- rewrite canonical media URLs;
- introduce client-side image transformation;
- change product/media ordering.

## Validation

Validated on the pinned Node 24.21.0 / pnpm 12.3.4 toolchain:

- Storefront typecheck: PASS;
- Storefront tests: 78/78 PASS;
- responsive candidate sort/dedupe/geometry/priority/decoding regression test: PASS;
- API typecheck: PASS;
- integration contract now asserts the immutable one-year derivative cache header;
- `git diff --check`: PASS.

The existing 320/640/960/1280 WebP + JPEG/PNG derivative generation and immutable delivery headers remain authoritative backend behavior.
