# Isolated cart-session evidence

Date: 2026-09-11. Explicit authority: Phase 01 Task 9 permits ordinary products in a temporary cart, without creating an order. The public crawl remains E001–E089; these nine additional responses use C IDs to distinguish session state and safe cart mutations.

| Evidence | Operation | Verified result |
| --- | --- | --- |
| [C001](C001.json) | GET empty cart | Anonymous empty state |
| [C002](C002.json) | GET observed discounted PDP | Existing purchase form inspected; public product from E053 |
| [C003](C003.json) | POST observed product form, quantity 1 | Add action response |
| [C004](C004.json) | GET cart | One line; subtotal/total 158,300 Toman |
| [C005](C005.json) | POST cart update, quantity 2 | Subtotal/total 316,600 Toman |
| [C006](C006.json) | GET cart with same cookie session | Two-unit total retained |
| [C007](C007.json) | GET checkout only | Address/review/coupon/auth controls and Zibal payment label visible in source |
| [C008](C008.json) | POST cart update, quantity 0 | Temporary line removed |
| [C009](C009.json) | GET cart | Empty state independently verified |

All responses returned 200. Three POSTs were limited to the ordinary product/cart forms; no checkout, login, registration, OTP, message, review, order or payment form was submitted. No real customer information was entered.

The [session script](../../../scripts/inspect-cart-session.py) uses an isolated in-memory cookie jar and rejects POST destinations other than the selected PDP and cart. Cookies, nonces and payload values are not written to disk or stdout. Sanitized JSON records retain public form field schemas, selected functional text, tables, metadata, response fingerprints and timestamps. Cookie storage was cleared after cleanup.

These captures do not validate browser UI, login merge, stock races, changed-price behavior, actual shipping calculation, final guest eligibility or payment operation. See [cart analysis](../../../docs/discovery/cart-current-state.md) and [checkout analysis](../../../docs/discovery/checkout-current-state.md).
