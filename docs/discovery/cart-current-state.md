# Cart current state

Evidence: initial empty crawl [E027](../../references/current-site/captures/E027.json), then an explicitly authorized isolated anonymous session [C001–C009](../../references/current-site/cart-session/README.md). Cookies/nonces were held only in memory and discarded. This tests server responses, not browser rendering.

| Behavior | Observed result / limitation |
| --- | --- |
| Anonymous entry | C001: empty cart returns 200 without login. |
| Add-to-cart | C002 inspected the existing discounted Ferrosomal product form; C003 POSTed quantity=1 using its observed product ID; C004 confirms one line in cart. No add-to-cart query URL was crawled. |
| Quantity update | C005 POSTed the observed cart update form with quantity=2; subtotal/total changed from 158,300 to 316,600 Toman. Cart input has min=0 and step=1; PDP input has min=1. |
| Removal | C008 submitted quantity=0 through that same update form. C009 independently fetched and verified an empty cart. Remove-link/undo UI was not clicked. |
| Totals | One unit: 158,300 Toman. Two units: 316,600 Toman. Unit × quantity reconciles in this sample. Shipping was not yet calculated; no separate tax line appeared. Do not interpret this as proof taxes/shipping never apply. |
| Discounts/coupon | Cart uses the observed PDP's current sale price (175,900 original → 158,300 selling). Cart shows a coupon field and apply control; no coupon was submitted or validated. |
| Price refresh | Reload returned the same unit price. Handling a real catalog price change remains unknown; production prices were not modified. |
| Availability validation | The available product accepted quantities 1 and 2. Stock limits, concurrent purchase races, unavailable-option rejection and reservation timing remain unknown. |
| Persistence | C006 retained the two-unit cart on another request with the same in-memory cookie session. Browser restart/lifetime/local storage and login merge were not tested. |
| Checkout | Empty session E042 redirects to cart; populated session C007 reaches checkout 200 with review and address fields. No checkout POST was made. |
| Indexing | Sampled cart/checkout responses are noindex/follow. |

**Observed rules:** zero quantity removes the tested line; a populated anonymous session can retrieve the checkout form; empty checkout redirects to cart. This does not prove guest order placement is allowed.

The ordinary temporary cart was cleaned up and empty state verified. No account, OTP, order or payment was created. Browser-dependent UI behavior remains unavailable. CART-001–004 and NFR-INT requirements distinguish these observed cases from proposed guarantees for races, stale prices, ownership and retries.
