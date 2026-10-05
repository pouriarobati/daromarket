# Storefront Wishlist

Date: 2026-10-05

Status: **Implemented for SF-BL-031**.

## Domain decision

Wishlist is a separate Product-level aggregate. It is not a Cart, does not store quantity, does not reserve Inventory, and does not snapshot price.

A saved item is identified by `product_id`. Current price, promotion, media, Brand, public route and availability are resolved from authoritative Storefront facts whenever the Wishlist is read.

## Ownership

Wishlist supports both anonymous and authenticated customers.

- Anonymous ownership uses an opaque, server-generated HttpOnly cookie token. Only a keyed hash is persisted.
- Authenticated ownership uses `customer_profile.principal_id`.
- A database constraint requires exactly one owner shape.
- One Wishlist is allowed per customer and one per anonymous token.

The production cookie is `__Host-daromarket_wishlist`; local development uses `dm_wishlist`. Duplicate or malformed cookies fail closed.

## Anonymous-to-customer merge

After successful OTP authentication, any anonymous Wishlist is merged into the customer's Wishlist inside the same database transaction:

1. create/find the customer Wishlist;
2. copy saved Product identities with `ON CONFLICT DO NOTHING`;
3. preserve already-saved customer items;
4. delete the anonymous Wishlist;
5. clear the anonymous Wishlist cookie.

Authenticated Wishlist reads/mutations also defensively merge a still-present anonymous Wishlist, making the transition restart-safe.

## Public contract

- `GET /api/v1/storefront/wishlist` — returns current Wishlist or an empty non-persisted view.
- `POST /api/v1/storefront/wishlist/items` — saves an active public Product and creates an anonymous Wishlist when needed.
- `DELETE /api/v1/storefront/wishlist/items/{productId}` — idempotently removes a saved Product.

Mutations remain same-origin protected and return the reconciled Wishlist view. Anonymous creation returns the secure ownership cookie.

`WishlistView` contains only:
- aggregate version;
- current public `ProductCard[]`;
- evaluation timestamp.

No owner identifier or token is exposed.

## Visibility and commerce correctness

Inactive/non-public Products are not exposed in Wishlist reads, but their persisted save relation is not rewritten by a read. Reappearing Products can therefore become visible again without fabricated data.

Wishlist ProductCards always use current Catalog/Pricing/Promotion/Inventory/Media/SEO facts. Saving an item never changes Inventory, Pricing, Cart, Checkout or Order state.

## Storefront UX

- Canonical ProductCard exposes an accessible heart toggle outside the Product link.
- PDP exposes the same save/remove action.
- The Account page presents the authenticated customer's saved ProductCards.
- The shared client store hydrates Wishlist once and serializes save/remove mutations so ProductCard/PDP/Account converge on one state.
- Buttons expose `aria-pressed`, explicit labels and shared minimum touch-target behavior.

## Persistence

Migration `0036_wishlist.js` creates:
- `wishlist`;
- `wishlist_item`;
- owner uniqueness/shape constraints;
- recent-item lookup index;
- explicit runtime DML grants.

## Validation

Required before publication:
- generated contract drift check;
- targeted API lint/typecheck/unit tests;
- Storefront lint/typecheck/unit tests and production build;
- migration/repository integrity checks;
- `git diff --check`.

The full integration baseline currently contains unrelated environment failures (price-period permissions and staff MFA setup); those must not be misreported as Wishlist regressions without evidence.
