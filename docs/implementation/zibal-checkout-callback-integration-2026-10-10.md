# Zibal Checkout start and verified Callback (2026-10-10)

Status: **Implementation wired, default disabled.** No live Zibal charge or settlement executed. Provider refund integration and end-to-end real gateway acceptance **remain blocked** pending verified provider credentials and business approval.

## Real payment flow

1. Customer places a checkout Order using the existing checkout flow; ownership is proven by the signed checkout recovery cookie.
2. The UI displays the **Zibal payment** button only when the server is a production Storefront and both explicit launch flags are enabled. Clicking POSTs to the same-origin Next proxy with a stable idempotency key.
3. The API enforces matching Origin, UUID, recovery-cookie ownership, and exactly one active Zibal attempt per order. The order row is locked before checking active attempts.
4. A new Payment Attempt is created and atomically claimed as `redirect_pending` before calling Zibal. The gateway `request` is outbound and has a hardcoded HTTPS origin, timeout, response-type and amount validation.
5. Returned `trackId` is persisted on `payment_attempt.provider_reference` **before** the customer receives a redirect to the HTTPS Zibal start page.
6. User returns to `/api/payment/zibal/callback`. A read-only lookup matches the stored track ID to the Payment Attempt and its immutable Payment amount, without accepting any client-provided amount or order ownership.
7. Backend calls provider `verify` server-to-server, requires provider result 100, verified state 1 and the exact IRR amount. Then it passes a stable external Event ID and hash to the existing atomic `applyProviderEvent` Payment state machine. Verified Capture is idempotent and commits Inventory reservation under the existing business rules.
8. Callback redirects with a 303 to the first-party Checkout recovery page, which refetches the actual status from the backend. Query parameter `success` from Zibal is ignored as a source of truth.

## Activation / secrets

- Real gateway routes register only when `DARO_ENV=production`, `DARO_ZIBAL_ENABLED=true`, `DARO_ZIBAL_REAL_PAYMENTS_ACKNOWLEDGED=true`, `DARO_ZIBAL_MERCHANT` is valid and the public origin is HTTPS.
- API configuration validation refuses an enabled gateway outside production, or without the merchant/explicit acknowledgement.
- Storefront exposes no merchant token/secret and displays the button only under production + both flags. Credentials must be supplied from production secret management; do not place them in source code, Git, GitHub issues or chat.
- The default remains **disabled** on development and staging, irrespective of merchant token presence.
- Local payment simulator has separate, stronger opt-in and loopback checks, and never connects to Zibal or sends real notifications.

## Failure behavior and outstanding provider evidence

- If the outbound request times out or the attempt reference cannot be committed, do **not** create a second PSP transaction automatically. The Attempt remains pending and needs provider-side reconciliation; duplicate requests with different idempotency keys are blocked.
- If verify returns anything other than a confirmed matching payment, the Checkout UI shows **pending verification**. No fabricated `captured` or `failed` state.
- Provider `result=201` (previously verified) without an already recorded local capture also needs a provider-ledger recheck.
- A local Payment captured by a _different_ provider cannot make an unverified Zibal attempt look successful.
- Still required before release: provider-approved callback/IP/security policy and merchant account, real or approved sandbox payment E2E, refund and settlement ledger reconciliation, retry job or manual pending Payment work queue, callback proxy/infrastructure rehearsal and operations signoff.
- Do not switch live flags on without recording signed-off PSP settlement, accounting, rollback and customer support runbooks.

Official SDK reference: https://github.com/zibalco/gateway-nodejs ; current documentation entry point: https://help.zibal.ir/ipg/
