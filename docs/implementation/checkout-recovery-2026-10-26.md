# Checkout recovery and explicit retry — 2026-10-26

## Behavior

- Checkout creation retains a session-only SHA-256 body signature, version and idempotency key. Recipient details are not persisted in browser storage. Re-entering an identical request after refresh preserves its key; changed input/version gets a new key.
- Order creation persists the exact fingerprint body, version, key and pending marker before dispatch. A pending request survives refresh; recovery is GET-only. After a successful no-result lookup, an explicit customer click can retry the same operation. Network errors, 5xx, RequestInProgress and IdempotencyConflict never automatically replay the POST.
- Before a new order POST, recover any committed order, reread checkout and cart, and require review when cart/pricing/shipping changes. Show current cart items/subtotal and return to cart to recompute delivery rather than silently submitting new totals.
- Shipping/order/payment errors display bounded Persian messages based on code/reasonCode. No raw provider or exception messages reach customers.
- Payment initiation reads the owner-scoped payment-result endpoint before dispatch. Pending attempts block all payment providers together. Recovery never contacts a PSP. It can return an existing Zibal/local redirect, with URL allowlisting again in the browser. Known failed attempts permit a fresh key; uncertain outcomes retain the prior identity/body.
- Zibal/Digipay starts honor the supplied idempotency key. The shared payment application rejects a fresh key while any provider (including the same provider) has an active attempt; same-key replay remains available.
- Existing expired, order-free checkout cleanup and valid open-checkout resume behavior are preserved.

## Boundaries

No schema migration, real payment, production deployment, credential duplication or destructive data reset. Session storage contains order fingerprints/payment scenarios and a hash for initial recipient requests, never personal recipient data. If storage cannot persist an operation, no POST is sent. Closing the browser tab loses this session-only record; server ownership/idempotency/active-payment guards remain authoritative.

An inconclusive PSP response remains pending until authoritative reconciliation. Digipay's existing schema does not retain its redirect URL; an ambiguous Digipay ticket cannot be resumed via a fabricated URL or another provider call. The UI directs the customer to status recovery/support. This change does not add provider reconciliation or infer failure from a timeout.

## Validation

- Storefront unit tests: 183 passed; shared/API/Admin/script unit suites also passed (one existing script test skipped).
- Typecheck and lint passed before final integration recheck.
- Built Storefront browser audit: 9 groups passed, including changed cart without POST, uncertain order response, refresh, GET-only recovery, exact key/body/version on explicit retry, pending payment lock, recovered redirect and fresh key after confirmed failure. Provider responses are synthetic and loopback-only.
- Product integration: 7 tests/subtests passed against the guarded test database, including payment recovery, revoked ownership, same-provider duplicate prevention and retry after confirmed failure. Other integration tests passed in the preceding full run.
- The shared search fixture now uses a long random suffix so fuzzy matching does not include old retained test fixtures and exceed the facet bound. Production search behavior is unchanged.
- Final rebase, combined checks and localhost release evidence are recorded separately; these results alone do not claim a live deployment.
