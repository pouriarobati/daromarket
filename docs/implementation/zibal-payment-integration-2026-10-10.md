# Zibal Payment Integration — 2026-10-10

Status: **code integrated behind disabled-by-default feature flags; live merchant/payment test still required**.

## External reference

- Official documentation: https://help.zibal.ir/ipg/ (JS-rendered). Cross-checked request/verify paths with Zibal's published Node.js SDK `https://github.com/zibalco/gateway-nodejs`.
- Request: `POST https://gateway.zibal.ir/v1/request` with `merchant`, `amount` in **IRR**, `callbackUrl`; successful `result=100` yields `trackId`.
- Redirect: `https://gateway.zibal.ir/start/{trackId}`. Never redirect to an untrusted provider-returned URL.
- Verify: **server-to-server** `POST https://gateway.zibal.ir/v1/verify` with `merchant` and the previously stored `trackId`. Accept `result` 100/201 **only** with `status=1` and an exact amount match to the immutable Payment amount; otherwise keep Payment pending for investigation.
- `result=201` is the already-verified case; it is never accepted without paid status and original amount. No callback `success`, `status`, phone, query amount, referrer, or browser payload is trusted as proof of payment.

## API and full Checkout flow

1. Existing Checkout places the Order using existing inventory reservation and idempotency rules.
2. When enabled, the checkout summary displays **پرداخت امن با زیبال**. Its Next.js BFF checks same-origin/CSRF and forwards the browser's checkout recovery cookie.
3. `POST /api/v1/storefront/checkout/{checkoutId}/zibal` requires an existing, owned checkout result and a bounded idempotency key. Server creates/reuses a `PaymentAttempt` with `provider_code=zibal`, reads canonical IRR Order total from database and calls Zibal Request.
4. The returned `trackId` is stored in `payment_attempt.provider_reference` and the attempt state becomes `redirect_pending` before a URL is returned. Exact `trackId`/Attempt uniqueness and transaction locking protect replay.
5. Zibal returns to the configured HTTPS API callback: `GET /api/v1/payments/zibal/callback?checkoutId=...&paymentAttempt=...&trackId=...`. The server matches all three values to the persisted Checkout, Payment and Attempt **before** any external Verify call.
6. A successful authoritative Verify with exact amount calls the existing `applyProviderEvent` domain transaction; the event has a stable external ID for idempotency, and the existing payment state machine owns Order transition, inventory, SMS and audit trail.
7. Failed/cancelled/incomplete/ambiguous returns **do not** mark the Order paid/failed and are redirected to the same Checkout summary with `payment=pending`. Operators must reconcile uncertain results from Zibal, especially a verified provider charge not persisted locally.

## Configuration

Set these **only on the API server**, preferably a secret manager or untracked runtime environment:

```dotenv
DARO_ZIBAL_ENABLED=true
DARO_ZIBAL_MERCHANT=YOUR_ZIBAL_MERCHANT_IDENTIFIER
DARO_ZIBAL_CALLBACK_URL=https://YOUR_PUBLIC_API_HOST/api/v1/payments/zibal/callback
DARO_ZIBAL_TIMEOUT_MS=5000
```

Then set on the separate Storefront server:

```dotenv
DARO_STOREFRONT_ZIBAL_ENABLED=true
```

Both toggles are **off by default**. The storefront flag must not be enabled until the API and merchant are available. There must be no `NEXT_PUBLIC_*` Merchant exposure. HTTPS must terminate at the public API ingress and forward to the backend reliably. If the provider panel requires IP allowlisting, use the **egress public IP of the API host**, not the customer's home IP.

To test with a non-production merchant, use an authorized Zibal test account and a publicly reachable, isolated HTTPS callback address. Never enable a real Merchant in a local mock environment.

## Failure and security handling

- All prices are stored in IRR. The amount sent to Zibal is the immutable Order total (not frontend/Toman calculations). Provider amount mismatch leaves Payment unchanged.
- Duplicate clicks reuse a per-page Idempotency Key. A start request can safely replay a previously stored reference. Repeated callbacks are de-duplicated by `payment_provider_event(provider_code, external_event_id)` and terminal Payment state.
- Provider body length, request timeout, JSON format, trackId and receipt format are validated. No provider raw payload, PAN, customer contact data or Merchant value is written to application logs or Git.
- When Zibal is unavailable or the result is ambiguous, do not retry bank capture or auto-reverse. User can safely return to checkout, while manual reconciliation is required.
- Zibal's publicly verified gateway API does **not** establish a general-purpose Refund API contract; `refund` is intentionally unsupported and must use a separate approved provider process/workflow. Do not mark refund complete without external reference.
- Callback endpoint must not be considered authenticated. Security derives from the saved Checkout/Attempt/trackId linkage plus server-to-server verification. Further production improvements: provider reconciliation worker for callback/network failures, rate-limit/abuse monitoring, a back-office refund/settlement evidence workflow.

## Acceptance gates

- API and Storefront unit/typecheck/build/integration and real E2E with the authorized Merchant.
- Provider response codes for test success, cancel, failure, repeat, wrong amount, expired callback and PSP outage.
- Verify actual status/refNumber/amount shape using the merchant's current API version.
- Prove double-click and callback replay never duplicate captured payment, stock commitment, SMS or Order transition.
- Verify gateway egress IP, callback ingress TLS, S3/DB backup, logging/alerting and real refund SOP.
- Do not conclude Production readiness from CI success alone; eight Class-D launch blockers still need external owner evidence.
