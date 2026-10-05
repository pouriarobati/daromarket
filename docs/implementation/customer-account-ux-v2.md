# SF-BL-047 — Customer Account UX V2

Status: Implemented.

## Scope

This slice completes the customer Account workspace around the existing authenticated Customer domain without introducing a parallel account model.

Implemented surfaces:

- coherent in-page navigation for profile, addresses, wishlist, orders and security;
- profile editing with current first-party Customer profile contract;
- address listing/creation/removal through existing optimistic-versioned address APIs;
- existing Wishlist and Back-in-stock account surfaces retained inside the same workspace;
- Order Tracking V2 retained as the authoritative order/shipment presentation;
- active-session listing and remote revocation for non-current sessions;
- explicit current-session handling that directs the customer to normal logout instead of revoking the session through the remote-session endpoint.

## Session and security contract

The API adds read and revoke operations for authenticated customer sessions.

Session presentation exposes only bounded operational facts:

- session ID is used only as the opaque API resource key and is not rendered to the customer;
- current-session marker;
- issued, last-seen, idle-expiry and absolute-expiry timestamps.

Raw session tokens and token hashes never leave the backend. Listing is scoped to the authenticated customer and excludes revoked/expired sessions. Revocation is idempotent for a non-current owned session. The current session cannot be revoked through the remote-session action and must use Logout.

## UX / accessibility

The Account workspace uses Storefront V2 surfaces, semantic section headings and an accessible navigation landmark. Mobile navigation scrolls horizontally rather than compressing labels, and session actions remain full-width/touch-safe on compact screens.

Customer-facing order/session status copy is mapped from bounded application state; internal database IDs or raw internal status codes are not shown.

## Validation

Validation includes contract generation consistency, API/Storefront typecheck and lint, unit suites, customer-account PostgreSQL integration including owned session listing/revocation, and Storefront production build/runtime smoke.

Production deployment is not implied by this implementation.
