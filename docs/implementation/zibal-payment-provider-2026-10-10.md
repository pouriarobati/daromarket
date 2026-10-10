# Zibal IPG integration — server-side transport foundation

**Status: Provider request/verify client implemented; Checkout activation is NOT complete. No real payment was sent.**

## Protocol

- Request: POST `https://gateway.zibal.ir/v1/request`, body `merchant`, integer `amount` in IRR, HTTPS `callbackUrl`, `orderId`.
- Redirect: `https://gateway.zibal.ir/start/{trackId}`.
- Server-side verify: POST `https://gateway.zibal.ir/v1/verify`, body `merchant`, numeric `trackId`.
- Treat provider result `100`, status **1**, and exact IRR amount match as mandatory to report captured. HTTP 200, a callback `success` value, or a track ID alone are not proof of payment.
- Refuse unexpected response content types, invalid IDs/amounts, provider redirects, excessive response size and non-HTTPS callback URLs. Do not log merchant credentials or provider response bodies.
- A verified result includes a stable provider event identifier and SHA-256 digest for downstream idempotent `applyProviderEvent`.

## Remaining implementation before enabling the checkout button

1. Set `DARO_ZIBAL_MERCHANT` through a secret manager or ignored local environment file. Do not commit the merchant value, even if it is a test merchant. Do not send it in ChatGPT.
2. Add configuration wiring for each deployment with strict production HTTPS, explicit enabled toggle and a mock-only staging provider. The current environment settings do not yet expose these fields.
3. Implement a durable Payment Attempt initiation flow binding Zibal `trackId` to the application's `payment_attempt.id` BEFORE redirect, respecting idempotency and provider timeouts. No duplicate provider start on retry.
4. Implement the public Zibal GET callback route and lookup `trackId` from storage, not browser input for expected money. Verify server-to-server, compare the stored amount and provider ownership; atomically call existing payment state machine once. Treat unclear outcomes as pending/reconcile, not failed or paid.
5. Validate out-of-order callbacks, repeated notifications, provider timeouts and late-capture versus cancelled/expired Orders with integration tests, real sandbox credentials and a staged callback URL.
6. Implement refunds only after obtaining a provider-approved refund API contract and testing refund ownership, partials and idempotency; this transport does not implement refunds.

## Review sources

- https://help.zibal.ir/ipg/ — Zibal documentation (site loads API details client-side)
- https://github.com/zibalco/gateway-nodejs — official Zibal Node SDK examples

**Never switch to real money until the E2E payment flow, accounting/PSP settlement and business approval gates pass.**
