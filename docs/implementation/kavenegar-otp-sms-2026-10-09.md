# Kavenegar OTP and SMS Provider — 2026-10-09

Status: **Implemented and tested locally; live dispatch NOT enabled.**

## Architecture decision

Existing customer identity service owns OTP generation, 6-digit verification, expiry (5 min), rate limits, hashed challenge storage, verification attempts, session cookies and audit boundaries. Kavenegar only delivers the code; it never verifies the user.

- OTP: `POST https://api.kavenegar.com/v1/{API-KEY}/verify/lookup.json` with `receptor`, `token`, `template`, and `type=sms`. Template must be created and **approved** in the provider console; e.g. name `daromarketlogin` with the `%token` placeholder. The template name in configuration must match the approved name.
- Generic transactional SMS: `POST https://api.kavenegar.com/v1/{API-KEY}/sms/send.json` with `receptor`, `message`, `sender`. Sender line must be authorized in the provider console.
- Provider adapter is in `modules/notification/kavenegar.ts`, independent of HTTP endpoints or UI. It provides `sendKavenegarOtp` and `sendTransactionalSms`; no controller exposes an arbitrary SMS-send endpoint.
- Existing webhook OTP provider remains available, but is mutually exclusive with Kavenegar to prevent double-sending. Local development without configured providers still returns a development OTP code. Production fails startup if neither provider can deliver OTP.
- Kavenegar's HTTP status and JSON `return.status` both must indicate success. `messageid` is a provider _acceptance_ receipt, not proof that the recipient received the SMS. Query delivery status separately when a delivery-tracking feature is approved.
- Delivery failure invalidates the newly created challenge, and does not return secret/provider responses to clients. No retries are performed for ambiguous timeouts (could duplicate an SMS).

## Environment variables (server-only)

| Variable                    | Example           | Notes                                                                     |
| --------------------------- | ----------------- | ------------------------------------------------------------------------- |
| DARO_SMS_PROVIDER           | `kavenegar`       | Explicit opt-in; `disabled` is default                                    |
| DARO_KAVENEGAR_API_KEY      | `<secret>`        | Credential from Kavenegar console. **Never commit / expose client-side.** |
| DARO_KAVENEGAR_OTP_TEMPLATE | `daromarketlogin` | **Approved** Verify/Lookup template.                                      |
| DARO_KAVENEGAR_SENDER       | `1000xxxxx`       | Required for general SMS; not required for OTP.                           |
| DARO_KAVENEGAR_TIMEOUT_MS   | `3500`            | Optional, 500–10000 ms.                                                   |

Set these in protected production environment variables or ignored `.local/api.env` and `.local/worker.env` if intentionally testing. Do not add an API key to `.env.example`, browser variables (`NEXT_PUBLIC_*`), logs, git, screenshots or tickets. With the current architecture, `localEnvironment` obtains API secrets from `.local/api.env`; the worker needs its own profile when future notification jobs are enabled.

Legacy transport `DARO_CUSTOMER_OTP_WEBHOOK_URL` and `DARO_CUSTOMER_OTP_WEBHOOK_TOKEN` must NOT be set when `DARO_SMS_PROVIDER=kavenegar`.

## Activation checklist

1. Set up Kavenegar account, production service plan/credit, API key and permitted sending IP; confirm sender line.
2. Create/approve the Verify/Lookup template and agree exact brand copy.
3. Configure environment securely and restart API with approved rollout window; do not alter the local development profile for normal development.
4. Run mock HTTP contract tests, rate-limit tests and live SMS smoke **to an authorized test phone only**; verify latency, expiry, verification, duplicate issuance protection, and provider failure.
5. Monitor sanitized delivery errors, operational cost and failure rate without disclosing mobile numbers, tokens, secrets or full provider URLs.
6. For order accepted, payment confirmed, shipping, delivered, and back-in-stock messages, agree event mapping, recipient consent/business rules, text templates and sender; implement durable outbox + idempotent delivery processing and delivery status history **before enabling automatic send**.

## Scope/trade-offs

- Included: Production-safe provider adapter, configuration validation, OTP integration, generic transactional SMS transport, mockable unit tests.
- Deferred: Provider account credentials, real message sends, business-event triggers, durable SMS outbox, automatic retries, delivery-status reconciliation, back-in-stock dispatch, Admin SMS template controls.
- Provider acceptance is not carrier delivery; avoid claiming guaranteed receipt.
- Reference: https://kavenegar.com/rest.html
