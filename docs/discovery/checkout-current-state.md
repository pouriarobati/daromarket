# Checkout current state

Evidence: empty-session [E042](../../references/current-site/captures/E042.json) and populated anonymous-session [C007](../../references/current-site/cart-session/C007.json). The latter was retrieved after adding two units to an isolated temporary cart; no checkout form was submitted and the cart was then emptied.

| Area | Observed result / remaining uncertainty |
| --- | --- |
| Entry/state transition | Empty checkout returns 302 to cart. Populated anonymous checkout returns 200 at `/checkout/`, with noindex/follow. |
| Authentication | A login prompt and create-account/phone-or-email/password/OTP controls appear in source. Anonymous retrieval of the form is confirmed; whether login/OTP is required at final submission remains Unknown / Requires Business Confirmation. |
| Billing/customer fields | First/last name, company, state/province, city, address lines, postcode, telephone and email are present. No customer data was entered. Exact mandatory rules require rendered/server validation; field presence is not proof every field is mandatory. |
| Alternate delivery address | A different-address checkbox and separate shipping name/company/address/state/city/postcode/phone fields are present. Conditional visibility and city loading were not executed. |
| Delivery | The review asks for a complete address before shipping options can be shown. No destination was entered, so carrier/method/cost/eligibility remain unknown. E030's free-shipping threshold is marketing copy, not a validated pricing rule. |
| Order review | Product ×2 with subtotal and total 316,600 Toman is displayed. Shipping is unresolved; no separate tax line appeared in this empty-address sample. |
| Coupons | Coupon prompt/input/apply control appears; no code was submitted. Eligibility, stacking and invalid-code handling remain unknown. |
| Payment selection | Source displays **پرداخت امن زیبال** and a payment-method radio control describing Zibal card payment. This is an Observed provider label/configuration, not confirmation of a functioning contract, gateway request or settled payment. |
| Notes/privacy | Order-comments field and personal-information processing notice appear. No note or personal data was sent, and no legal acceptance was performed. |
| Submission/validation | Place-order and update-totals controls exist. Neither was submitted. Required-field validation, guest purchase eligibility, payment handoff/return, retries, success and failure states remain unknown. |

No real order, payment, account or OTP was created. Cookies/nonces were transient and not persisted in artifacts; [C009](../../references/current-site/cart-session/C009.json) confirms cart cleanup.

Future CHECKOUT/ORDER/PAY requirements are Recommendations with acceptance criteria. Resolve Q-CUS-01, Q-PRI-01/02, Q-PAY-01/02 and Q-FUL-01/02 before finalizing the transaction contract. Browser rendering/mobile behavior remains unavailable; HTTP form observation does not replace those checks.
