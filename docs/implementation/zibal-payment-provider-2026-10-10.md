# Zibal Payment Provider — API & Checkout integration (2026-10-10)

**Scope:** Add gateway adapter, owned Checkout payment initiation, callback/verification, and guarded payment state transitions. **Real financial requests have not been made. Production merchant approval remains required.**

## Provider contract and source

- Reference: https://help.zibal.ir/ipg/ (client-rendered official documentation) and the public Zibal GitHub integration examples: https://github.com/zibalco/wordpress-zibal-ClassiPress and https://github.com/zibalco/gateway-nodejs.
- Gateway request: `POST https://gateway.zibal.ir/v1/request` with `merchant`, `amount` in **IRR**, HTTPS `callbackUrl`; provider response `result=100` yields `trackId` and redirect to `https://gateway.zibal.ir/start/{trackId}`.
- Return: browser goes to `GET /api/payments/zibal/callback?attemptId=...&token=...`; the Storefront proxies to the API. The callback's `success` or `status` query arguments are **not** treated as proof of payment.
- Backend makes its own `POST /v1/verify` call using the saved `trackId` and Merchant, validates the verified amount against the persisted `payment.amount_irr` and checks the expected success/status. It applies the already-existing `applyProviderEvent` path with a stable provider event ID, reservation reconciliation, audit and Outbox effects.
- Successful `result=100` with `status=1` is recognized. An already-verified `result=201` response is recognized only when `status=2` **and amount is present/matching**; all ambiguous or schema-incompatible responses stay pending for manual investigation.
- Provider refunds are deliberately **disabled** until the current provider-specific refund contract (including idempotent request and independent status verification) is obtained and exercised in a sanctioned environment. Existing order refund intent does not initiate real bank transfers.

## Config and credentials

Set the following **only in** ignored `.local/api.env` or production secrets manager; do not commit secrets or paste them into GitHub:

```dotenv
DARO_ZIBAL_ENABLED=false
DARO_ZIBAL_MERCHANT=
DARO_ZIBAL_TIMEOUT_MS=5000
```

- `.local/api.env` was prepared with the keys, with disabled status by default. Keep `false` until merchant activation, appropriate domain binding, HTTPS public origin and callback verification are confirmed.
- The provider host is hardcoded to the expected official HTTPS gateway; remote-supplied redirect URLs are **not** trusted. Storefront validates exact gateway hostname and `/start/{trackId}` path.
- Production rejects the provider's test Merchant `zibal`. No provider API keys or PAN/card data are collected by the Storefront.
- Current application Environment values are `development`, `test` and `production`. A separate true-isolated staging setup must not accidentally use a live PSP Merchant; use a controlled mock transport or provider-authorized test Merchant. Infrastructure/source DNS/SSL and merchant domain registration are external launch dependencies.

## Payment routes

| Endpoint                                             | Who                                         | Behavior                                                                                                                                         |
| ---------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/storefront/payments/zibal/availability` | Public                                      | Enabled/disabled only, never merchant code                                                                                                       |
| `POST /api/v1/storefront/payments/zibal/start`       | Checkout recovery cookie + same-origin POST | Creates or reuses a Zibal attempt for the owned Order, only with live Inventory Reservation and matching amount                                  |
| `GET /api/v1/storefront/payments/zibal/callback`     | Signed one-attempt callback URL             | Loads the saved track ID, re-verifies against Zibal directly and only then attempts a `captured` transition; redirects to owned Checkout summary |

Next.js Storefront routes under `/api/payments/zibal/{availability,start,callback}` proxy these endpoints with the existing same-origin boundary. Checkout displays 'پرداخت آنلاین با زیبال' **only when enabled**; retrying a confirmed start reuses the same stored trackId. After redirect users may refresh the checkout to observe authoritative payment status.

## Idempotency, race and anti-fraud protections

- Attempt identity is stable per Order: `zibal-order-{orderId}`. The API obtains the Checkout recovery ownership proof first and validates the persisted Order amount, Payment attempt and active Reservation.
- Migration `0068` adds `payment_attempt.state='requesting'` and an index for operational reconciliation. A DB-serialized transition from `created` to `requesting` precedes external network traffic; concurrent calls cannot start two transactions.
- A successful request saves Zibal `trackId` and moves the attempt to `redirect_pending`, then the browser may redirect. Replays reuse the original gateway URL.
- A provider timeout, unknown result or failure to persist the track ID leaves the original attempt in `requesting` (needs operator reconciliation); the code does not blindly initiate a new charge. Monitor these attempts.
- Callback URL is bound to Attempt UUID with HMAC-SHA256 using the existing server-side identity key; invalid tokens, track ID mismatch or amount mismatch never capture.
- Payment completion uses existing `payment_provider_event` uniqueness, Order/Payment state machine and inventory-hold reconciliation. Late capture after reservation expiry produces a human-review workflow instead of re-reserving or shipping stock.
- The existing Checkout cookie prevents reading or charging another customer's Order. No charge is initiated by mere page refresh or by opening the availability endpoint.

## Before Production

1. Obtain Zibal Merchant code and confirm the checkout domain/HTTPS callback URL with the PSP. Enter the Merchant in local **ignored** env / secret manager and set `DARO_ZIBAL_ENABLED=true` only in the authorized environment.
2. Apply and validate forward-only DB migration 0068 via approved DB migrator; deploy API, Storefront and worker together. Do not run a live payment to smoke-test an uncontrolled staging site.
3. Exercise gateway request, successful Verify, failed/cancelled callback, repeated browser callbacks, amount mismatch, timeout and late capture in a provider-authorized test environment. Capture provider evidence without exposing card or customer details.
4. Enable merchant reconciliation dashboard, payment alerting and `requesting` attempt monitoring; map Refund/Settlement only after contract and PSP approval.
5. Perform complete Checkout → payment → Order → shipment E2E on isolated staging and preserve critical SEO/analytics flows.

**Not claimed:** actual Merchant verification, settled payout, refund API certification, production rollout, or completion of the Class-D payment/operations launch blockers.
