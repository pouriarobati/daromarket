# Phase 42 — SEO Migration & Redirect Cutover

Status: implemented.

## Previous decision

Phase 13 kept most redirects deferred because equivalent target runtimes and identity evidence did not yet exist. In particular, Cart/Checkout/Account and product Search mappings were not executable at that time.

## Reason for change

Phases 31–41 now provide executable Cart, Checkout, Customer Account and product Search contracts. Their semantics can be verified against specific legacy URLs without inventing Product/Category/Brand or Content identity.

## Decision

- Preserve legacy `/cart/` and `/checkout/` directly.
- Permanently redirect `/my-account/` to `/account/`.
- Permanently redirect `/my-account/orders/` to `/account/#orders`.
- Permanently rewrite legacy product-only searches using `post_type=product` to the new `/search/` contract.
- Preserve supported price ordering and pagination during product-search rewrites.
- Reject ambiguous query states containing unsupported filters instead of silently dropping intent.

## Intentionally deferred

- Generic `/shop/` listing redirects: the current empty Search state is not equivalent to the legacy Shop listing.
- Legacy stock/price filter combinations without a search query.
- Product, Category and Brand path changes without imported owner-identity evidence.
- Content/blog/support redirects without traffic/backlink/content-owner evidence.
- Wishlist, Comparison and order-tracking routes until equivalent runtimes exist.

## Runtime

A Next.js Proxy performs the executable legacy rewrites before page rendering. Redirects are direct 308 responses; no redirect chains are introduced by the approved application mappings.

The Phase 42 register contains all 89 evidence rows from Phase 13 and upgrades only evidence whose equivalence is now proven.

## Validation

- Redirect register generator: 89/89 rows.
- Redirect safety validator: pass.
- Storefront typecheck: pass.
- Redirect resolver assertions: pass.
- Storefront production build: pass; Next reports the Proxy runtime.
- Built-runtime checks return one-hop 308 for Account, Account Orders and legacy product Search.
- Full Storefront test command still exposes pre-existing NodeNext/test-harness errors in Cart/Account sources; no Phase 42 assertion failed.
