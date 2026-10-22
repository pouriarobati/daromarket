# Checkout lost-response recovery hardening (2026-10-23)

## Problem

The checkout E2E step that drops the order response failed once in CI ([run 39744044014](https://github.com/robatec/daromarket/actions/runs/39744044014)): the order was committed (201), but after 30 s the page still showed the review step with no confirmation and no error, and no `/result` response had been received. The browser-side `placeOrder` and `recoverOrder` requests had no timeout (only the Storefront proxy's upstream call is bounded at 15 s), and recovery was attempted once. A request stalled between the browser and the Storefront therefore left the customer on "در حال ثبت سفارش…" indefinitely, unsure whether the order exists.

The exact stall in that run was not reproduced: 8 local runs and 14 CI probe runs passed, with recovery completing in 0.1–0.27 s.

## Change

- `placeOrder` aborts after 20 s (`ORDER_REQUEST_TIMEOUT_MS`), then runs recovery.
- `recoverCommittedOrder` (`apps/storefront/src/cart/checkout-loading.ts`) bounds each `/result` request at 8 s and retries stalls and non-404 failures twice (after 1 s and 2 s) before the existing "status unknown" message. 404 still means no committed Order (or no ownership proof) and is not retried. No order is ever re-submitted by recovery.
- E2E diagnostics: on failure the step reports a request timeline and every browser request still open with its age; on success it prints the timeline.

## Validation

- Storefront unit 158/158, including three new recovery tests (stall → retry → found; bounded retries then error; 404 without retry) that fail without the change.
- Local E2E (Playwright Chromium 156) PASS. A one-off local variant that held the order response open instead of dropping it recovered the committed order at 20.0 s and showed the confirmation (not kept in the suite, as it adds 20 s).
- 14 CI probe runs of the diagnostic build on `probe/checkout-flake-*` branches passed.
- Limitation: because the CI stall was not reproduced, it is not proven that this was its cause; the diagnostics will identify any recurrence.
