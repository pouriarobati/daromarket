# Checkout recovery proof and shipping access security — 2026-10-15

**Implementation status:** locally implemented and validated against fresh checkout/cart fixtures. Integration **34/34 PASS**, clean/partial/repeat migration validation **PASS**, API/Storefront production build **PASS**, browser E2E including trailing-slash Shipping Options and Checkout Result URLs **PASS**. **Production rollout remains blocked** pending the explicit owner/Product/Support lifetime and compatibility decision. No real sessions, customer orders or payment-provider credentials were used.

## Observed previous state

- `GET /api/v1/storefront/checkout/{id}/result` was already a registered API route. It required a fixed 43-character recovery cookie, but that value was deterministically derived from the server key and checkout attempt ID. It had **no independent server-side expiration or revocation**, allowing results to be retrieved indefinitely if a matching proof leaked.
- `GET /api/v1/storefront/checkout/{id}/shipping-options` was also registered; it checked ownership using the anonymous cart proof. A 404 without an owned checkout is an intentional non-enumerating response, not evidence of a missing route.
- Static configured shipping options already had a successful integration test; provider quote failures, unsupported destination, invalid address/weight and disabled methods are treated separately and must not be disguised as generic 404.

## New technical contract

- Migration `0074_checkout_recovery_proof.js` adds server-persisted, HMAC-hashed, individually revocable recovery proofs. Tokens are 32 cryptographically random bytes; no raw proof appears in the DB, analytics or response body.
- Every successful checkout start issues a fresh scoped proof. Idempotent replay _rotates_ the old proof and sets a new cookie; the original result-view capability is invalidated, while the client can retry the same attempt using the latest Set-Cookie.
- New cookies are `HttpOnly; SameSite=Lax; Path=/` with a temporary `Max-Age=86400`; on HTTPS the `__Host-` prefix and `Secure` flag apply. **The actual server DB record** enforces expiry even if a client alters Cookie headers.
- Result reads reject absent, malformed, duplicated, wrong-attempt, expired, and revoked proofs with the same non-enumerating `ResourceNotFound`. Cart/checkout access remains separately bound to the owned cart session; staff cookies do not authorize order-result reads. Sensitive result and shipping GET responses have `Cache-Control: no-store`.
- A scoped operator can revoke one attempt with `revokeCheckoutRecoveryProof(tx, attemptId, actor, reason)`. The persistent record includes `revoked_at`, `revoked_by`, `revoke_reason`. Runtime and migrator are separate database roles; no public revocation route was added.

## Deployment / migration blocker

The **24-hour** duration is a security-conservative, **unapproved operational assumption**. Before deploying, Product and Support must agree on how long payment status remains available to a guest (including late Zibal/Digipay callbacks, retry and support). It may need to be longer or accompanied by a verified customer-account recovery flow.

The new table **does not backfill** unverifiable prior deterministic cookies. During rollout, old Checkout result cookies will return 404: this is a deliberate fail-closed security change and a customer-journey migration risk. The approved rollout must include an incident response playbook, support messaging, expiry/renewal policy, and compatibility policy; **do not silently enable legacy proofs indefinitely**.

Local deployment and rollback are separate from Production: schema addition is additive; rollback to the legacy application without a rollout decision would re-enable stateless capabilities and is a security regression, so do not treat a plain code rollback as safe. Providers continue settling payments independently of guest result-view lifetime.

### Scoped local operator revocation (example only)

An authorized database operator must first authenticate through the controlled migration or incident-management workflow. Do not copy a cookie value or database password into a command line. Confirm the target `attempt_id`, environment and ticket/actor identity using approved records. In a transaction:

```sql
UPDATE checkout_recovery_proof
SET revoked_at = clock_timestamp(),
    revoked_by = 'approved-incident-operator',
    revoke_reason = 'credential-exposure-ticket'
WHERE attempt_id = $1::uuid
  AND revoked_at IS NULL
RETURNING id;
```

Record the number of updated rows and an audit ticket. Never revoke all active sessions to address a single exposed proof without separate owner approval. **Do not run this statement against Production from this project workflow.**

## Test evidence / acceptance

Integration fixtures use newly created local checkout/cart credentials, not historical Curl cookies. The suite checks successful shipping lookup and order retrieval, missing/foreign attempts and cart sessions, duplicate and wrong recovery cookies, proof hashed storage, bounded expiry and scoped revocation, same-browser read retry, and order/payment snapshot preservation. Migration validation includes separate clean/partial/repeat application gates. The Chrome E2E and local payment return flows are release gates; passing them **does not replace** Product/Support policy approval.

Outstanding security operations: verify reverse-proxy/APM/captured cURL redaction, formally investigate and revoke any actual exposed credentials in affected environments with authorized access, and perform gateway callback/refund regression before a Production rollout. This code alone cannot delete or retroactively redact the conversation's historical exposed data.
