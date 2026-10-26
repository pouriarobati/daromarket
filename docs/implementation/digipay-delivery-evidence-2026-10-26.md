# Digipay Credit/BNPL: durable verification and conditional delivery

Status: **implemented behind independent opt-in**, not externally validated against a real Digipay UAT merchant.

## Change

- Migration `0089_digipay_credit_purchase_delivery.js` creates an append-safe `payment_digipay_purchase` table keyed by an existing `payment_attempt.id`; records the UPG tracking code, CREDIT (5)/BNPL (13) type, IRR amount and time of server-side verification. Duplicate callback proofs must match every persisted field.
- Successful Callback verification and purchase proof insertion are committed **atomically** with the Payment capture event. A competing provider already capturing an Order cannot be treated as a valid Digipay capture.
- Provider client implements `POST purchases/deliver?type=5|13` with authorized Bearer token, verified Tracking Code, actual delivery event timestamp (Unix milliseconds), invoice ID and SKU code snapshots.
- A **worker-only** delivery processor selects a verified Digipay purchase only after Order + fulfillment are **delivered** and payment state is **paid/captured**. It freezes the invoice, products and request digest in a transaction **before** contacting Digipay. A successful provider response marks `delivered`; a timeout, error or ambiguous response marks `needs_reconciliation`. An abandoned `claimed` record is also **not retried**, intentionally. No merchant/provider PII is logged.
- Claims are single-use and fenced by UUID to prevent two workers from resending the same business commitment. The worker uses a bounded one-at-a-time sweep every minute, when explicitly enabled; stopped workers await any in-flight request on shutdown.
- Rows with inadequate product snapshot, missing delivery evidence, or excessive quantity move to operator reconciliation rather than generating invented Digipay fields.

## Mandatory deployment/contract gates

Environment variables on the **API + Worker**, via trusted Secret Manager, never repository:

```dotenv
DARO_DIGIPAY_ENABLED=false
DARO_DIGIPAY_DELIVERY_ENABLED=false
# Set true only if business/finance approves using immutable commerce_order.order_number as a Digipay invoice ID.
DARO_DIGIPAY_ORDER_NUMBER_AS_INVOICE_APPROVED=false
```

The second switch is accepted only when Digipay itself is enabled and `DARO_DIGIPAY_ORDER_NUMBER_AS_INVOICE_APPROVED=true`. An Order number is not inherently an invoice number; until the merchant and finance teams approve this mapping, do **not** turn delivery on.

Before enabling in UAT, complete provider sandbox authentication, an actual Credit and BNPL callback, verify amount and type, test duplicate/late callbacks, accepted `products` SKU list and invoice syntax, and confirm status transitions represent **customer receipt** rather than handover to carrier. Production requires the same evidence and finance approval. The UPG merchant must be restricted to Credit/BNPL; never simulate a real provider's financial settlement in local development.

## Operational reconciliation

A safe read-only operational query (run only by authorized staff; do not expose customer data):

```sql
SELECT d.delivery_state, count(*)::integer
FROM payment_digipay_purchase d
GROUP BY d.delivery_state ORDER BY d.delivery_state;
```

`needs_reconciliation` and stale `claimed` must be reviewed directly against Digipay merchant records **before** any resend or manual state correction. Do not blindly reset the row to `pending`. Legacy Digipay captures made _before_ Migration 0089 may require explicit PSP-backed evidence import; **never fabricate** tracking codes.

## Refund and reversal

Digipay UPG documentation distinguishes `purchases/verify`, `purchases/deliver`, `reverse`, `refunds` and credit settlement. Do not reuse Zibal refunds for Credit/BNPL. A contractual reverse/refund flow and settlement accounting remain separate P0 launch sign-off items.

Official documentation: https://www.mydigipay.com/developers/docs/upg/
