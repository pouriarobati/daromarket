# Digipay UPG installments — guarded implementation

**State:** Implemented and unit-testable, not merchant-approved or production-activated. `DARO_DIGIPAY_ENABLED=false` by default. No requests with real merchant credentials are made during development tests.

Source of truth: https://www.mydigipay.com/developers/docs/upg/#1

## Protocol and Domain boundaries

1. Server obtains a cached expiring OAuth Bearer token using `oauth/token`, grant type `password` in multipart FormData and Basic auth from `client_id:client_secret`. No token or password is rendered in the browser.
2. Customer places an Order, then selects Digipay. Ownership is proven with the existing HttpOnly checkout recovery cookie. An idempotent Payment Attempt is claimed and persisted before any provider request. Another in-flight PSP blocks switching to Digipay.
3. The service calls `tickets/business?type=11` with amount in **IRR**, customer mobile from Checkout, UUID Payment Attempt as the merchant's unique `providerId`, public HTTPS POST callback URL, and `basketDetailsDto` populated from immutable Order lines, actual SKU code and actual catalog brand. Explicitly approved merchant `sellerId`, `supplierId`, `categoryId`, `productType` are required. Missing line data blocks credit initiation.
4. Provider returns Ticket and Redirect URL. Both are validated against an environment-specific HTTPS allowlist and the Ticket is stored as the provider reference before the redirect is sent. An ambiguous timeout leaves the claimed attempt pending: no double-ticket creation.
5. Digipay sends form POST `amount`, `providerId`, `trackingCode`, `result` and `type` to the Storefront callback. Untrusted values cannot capture payment. The Storefront forwards to Backend; Backend checks persisted Attempt, Order and amount, then makes `purchases/verify?type=5|13` server-to-server.
6. Only a successful verify result with matching providerId, trackingCode, exact IRR amount and credit/instalment gateway type can emit the existing idempotent `captured` payment event. Unknowns, cancelled callbacks, incorrect amounts or verification outages remain **pending reconciliation**, not `paid`.
7. Settlement, purchase delivery, cancellation, partial/full refunds and post-cutover historical finance reconciliation are separate domain workflows. Digipay docs distinguish `reverse`, `refunds`, `purchases/deliver`; this code intentionally does NOT auto-refund BNPL using another PSP's refund API.

## Configuration (API process only; use a private secret manager)

```dotenv
DARO_DIGIPAY_ENABLED=false
DARO_DIGIPAY_MODE=uat
DARO_DIGIPAY_USERNAME=
DARO_DIGIPAY_PASSWORD=
DARO_DIGIPAY_CLIENT_ID=
DARO_DIGIPAY_CLIENT_SECRET=
DARO_DIGIPAY_SELLER_ID=
DARO_DIGIPAY_SUPPLIER_ID=
DARO_DIGIPAY_CATEGORY_ID=
DARO_DIGIPAY_PRODUCT_TYPE=
DARO_DIGIPAY_BNPL_ONLY_CONFIRMED=false
DARO_DIGIPAY_TIMEOUT_MS=5000
# For live only: exact official provider-approved HTTPS redirect hostname
DARO_DIGIPAY_REDIRECT_HOST=
```

Activating UAT requires a valid HTTPS staging `DARO_PUBLIC_ORIGIN` and real UAT credentials, plus explicit confirmation that the merchant's UPG configuration **does not offer other payment methods**. UPG itself can include IPG and wallets: never let a customer pay by an unintended PSP and reject their capture afterward. If provider restrictions and supported Credit/BNPL codes are not validated in UAT, KEEP DISABLED. Live must be a Production environment; UAT may not be enabled in Production.

`DARO_DIGIPAY_PRODUCT_TYPE` is **merchant-approved catalog classification**, not a universal automatic inference; it is applied to all included lines. For a mixed catalog requiring per-Category/Product classifications, implement/admin-approve individual mappings before activation. The current code does not invent missing attributes, product type or terms.

## Test acceptance / launch gates

- OAuth and multipart token transport, expiry caching; Ticket JSON/body/headers, basket item completeness, Provider redirect host allowlist, server Verify success/mismatch/timeout.
- Local simulator remains loopback-only; it is separate from Digipay real UAT and may be used to test payment state transitions without money.
- A full UAT merchant test must confirm Digipay's accepted `providerId` form and redirect hostname, allowed installment types, `paymentGateway` verification coding, web POST callback content type, retry semantics, OTP/identity terms, payment scheduling, and the merchant's acceptance policies.
- Browser E2E: Order → Checkout → Provider redirect → POST callback → Verify → paid / cancelled / mismatch / repeated POST / late capture; verify inventory reservation and audit/outbox idempotency. Require a configured isolated staging PSP environment and official credentials.
- Financial sign-off: refund and cancellation provider support, delivery/invoice sync, settlement totals and ledger matching. Do not treat Typecheck/Unit PASS as end-to-end merchant approval.

## Local payment continuation hardening (2026-10-26)

- Migration `0087_digipay_redirect_recovery.js` adds a nullable, bounded `payment_attempt.provider_redirect_url`. A Digipay Ticket and its strictly validated HTTPS redirect URL are persisted in the same guarded update after the claim; no URL is invented from a Ticket.
- A repeated same-key start returns the already persisted, allowlisted URL without making a second PSP request. An ambiguous initiation with no trusted persisted URL continues to return `PaymentInitiationPending`; it cannot silently issue another Ticket.
- Owner-scoped `GET checkout/{id}/payment-result` can return a persisted Digipay URL only for an active, payable Order and after validating the current environment's approved redirect hostname. Unknown, cancelled and already-paid states never expose a resumable URL.
- Payment failure, capture and refund Outbox events now use the actual incremented Payment aggregate version. Repeated failed attempts had previously collided on the fixed version `1`, rolling back a legitimate subsequent failure. The integration flow exercises two sequential failed providers followed by a successful retry.
- API typecheck/lint, 160 unit tests, seven Product integration subtests and isolated migration replay/clean boot passed on the pinned toolchain. Actual UAT callbacks, merchant settlement and compensation are still separate acceptance tests; no live Digipay request was performed.

**Architecture note:** `Payment` owns attempts and provider state; Checkout owns order snapshots; Storefront only initiates and redirects. A cross-PSP in-flight guard prevents competing payments until reconciliation.
