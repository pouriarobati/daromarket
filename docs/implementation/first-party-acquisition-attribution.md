# First-party acquisition attribution (V1)

## Scope

Track **landed sessions**, cart progress, new OTP-verified registrations, order creation, and **paid orders and revenue** by acquisition source on the Marketing Dashboard. This is first-party observability, not a Torob product API or external order-tracking integration.

No tracking payload is sent to Torob. Torob crawler access and integration requirements remain a separate launch checklist.

## Capture

The Storefront sends bounded acquisition fields on the first document `page_view`:

- `source` and `medium` from `utm_source` / `utm_medium` when valid;
- optional `campaign` and `campaignContent` from `utm_campaign` and `utm_content`;
- if no UTM source, `torob_clid` or an external Torob referrer maps to `torob/referral`;
- external search-engine hostnames map to `organic`, other external hostnames to `referral`;
- absent external attribution maps to `direct/none`.

Only a **referrer hostname**, not referrer URL, path or query, is collected. The browser-supplied source fields are untrusted hints and are filtered by the backend's bounded allowlist. No `utm_term`, customer phone, names, free-text search or product-health search terms are included. Anonymous session IDs are replaced with server-issued feature-session cookies before persistence.

A valid `torob_clid` is used in the browser only to classify the visit as `torob/referral`; its raw identifier is neither transmitted nor persisted. Never send customer/order information to Torob or third parties without an explicit privacy and business approval.

## Authoritative conversions

- The signup link is inserted only after OTP commits a **new** `customer_profile`. Attribution runs in a separate guarded transaction, so an analytics write failure cannot undo registration or prevent login.
- Checkout order attribution is recorded atomically at order creation and already exists in `checkout_order_attribution`.
- `paidOrders` and `revenueIrr` use `commerce_order.payment_status='paid'`; a client-side `purchase` event cannot fabricate revenue.
- `orders` counts created orders including orders later canceled; `paidOrders` reflects the current paid status. Refund/net revenue, costs and ROAS are future metrics.

## Dashboard semantics

`acquisitionSources7d` is a **seven-day landing-session cohort**:

- each session with a page view in the seven-day period is assigned the **last non-direct touch within that session**;
- legacy page views without source fields are `unknown`, **not** `direct`;
- an add-to-cart, checkout, signup or order counts only when its event/link is in the seven-day window and matches that session;
- `paidSessions` counts sessions with at least one paid order; conversion rate is `paidSessions / sessions`;
- `paidOrders` may be greater than `paidSessions`; revenue is summed from paid orders in IRR;
- 30 rows sorted by paid revenue and then sessions, with no advertising-cost assumption.

These figures are **not upstream ad clicks**, since Torob, Google and social platforms must provide their own click counts. Sessions with blocked analytics or absent page views cannot be assigned a source, and returning buyers from a different browser/session cannot be stitched to a previous campaign in V1.

## Next increments

1. Consent/privacy retention review, coverage instrumentation checks, and staging E2E with real navigation and checkout.
2. Persistent anonymous visitor first-touch vs. last non-direct-touch attribution **across sessions**, with explicit lookback window.
3. Aggregate ad spend import, CAC and ROAS, plus returns/net sales and inventory margin.
4. Full registration dropoff, search-to-product funnels, campaign landing health, and cohort retention.
5. Validate Torob crawling after release cutover; enable product/order APIs only by a separate approval.
