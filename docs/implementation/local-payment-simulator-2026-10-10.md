# Local-only checkout payment simulator

**Environment: development and loopback only. The test gateway never calls Zibal or charges real money.** These are real database mutations to the local development Orders and Payments. Never connect the development DB to production/staging credentials.

## Installation & visibility

- Enable `DARO_LOCAL_PAYMENT_SIMULATOR=true` in **both ignored** `.local/api.env` and `.local/storefront.env` and restart both services. Environment profile defaults to **false**.
- Backend registration additionally requires `DARO_ENV=development`, loopback binding, loopback PostgreSQL `daromarket`, loopback public origin, and `DARO_SMS_OUTBOUND_ENABLED` not true.
- The UI is rendered only for `localhost` or `127.0.0.1` with exact matching configured `DARO_PUBLIC_ORIGIN` and explicitly enabled development flag.
- Nothing is exposed from these routes to staging or production (including API route registration); a LAN-accessible API bind intentionally disables the simulator.
- Tests must use locally seeded products, checkout, order and inventory only. It writes to `payment`, `payment_attempt`, `payment_provider_event`, `commerce_order`, reservations and audit history. Local simulator payment capture intentionally **does not enqueue SMS, marketing notifications or external outbox events**. Disable live Tapin, Kavenegar and other external integrations separately in local environments.

## Steps to exercise

1. Visit local Storefront and add a product to Cart. Complete Checkout until an Order number appears.
2. Under the order, choose one of seven test scenarios. The new Attempt is persisted and you are redirected to the **local test gateway screen**.
3. Click **Simulate Callback and Return** to deliver the selected outcome through `applyProviderEvent` (the existing Payment state machine); return to Checkout and refresh status.
4. Repeat callback on the simulated return endpoint only to validate stable external event deduplication. A paid order cannot be started again.
5. Use a **fresh** local test order for each scenario, to avoid prior terminal Payment states affecting expected results.

| Scenario                    | Expected Payment state                           |
| --------------------------- | ------------------------------------------------ |
| Successful verified capture | captured / order paid                            |
| Failure                     | failed / order failed                            |
| Buyer cancels at gateway    | failed with cancellation reason                  |
| Timeout / no callback       | created Attempt, Payment pending; no capture     |
| Duplicate callback          | same captured event ID replayed; one capture     |
| Late success                | failed event followed by verified captured event |
| Amount mismatch             | no captured event; pending reconciliation        |

The simulation's source of truth is **server-side**, embedded in an idempotency key associated with checkout and attempt. Browser cannot change scenario during return. Every start/return requires a valid Checkout recovery cookie and matching Order ownership. The local endpoint rejects non-loopback requests or invalid Origin. The actual amount cannot be specified by the client.

## Status of real Zibal

The Zibal transport (`request`/`verify`) is a separate module. Test scenarios never use its merchant or call its URLs; credentials belong in secret management. Production payment must stay disabled until the durable Zibal start+callback+settlement integration is independently validated. This mock is intentionally not a provider settlement or refund rehearsal.
