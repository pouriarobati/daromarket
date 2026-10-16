# Shipping Provider Failure and Validation Priority — 2026-10-16

**Scope:** Local Shipping Domain error classification and regression tests. No external payment, shipping, SMS or Production request.

## Observed defect

`quotePreparedOptions` previously checked `providerUnavailable` before `prepared.providerIssue`. On a provider-only Checkout where Tapin was disabled, even an otherwise independently known missing receiver address or product shipping weight was masked by generic `ServiceUnavailable` (HTTP 503), rather than the actionable field-specific `Conflict` (HTTP 409).

## Fix and explicit precedence

1. Keep successful static or provider quotes intact; return them when available.
2. Preserve Tipax's explicit provider minimum-value rejection.
3. When no options resolved, prefer known Checkout input defects: missing address/postal code, missing coordinates, unsupported city, or missing product weight.
4. Otherwise report provider outage as 503 when provider is unavailable.
5. Preserve empty list when no methods are configured; do not synthesize availability.

## Automated cases

- All-provider pricing with absent Tapin and otherwise valid inputs: **ServiceUnavailable / 503**.
- Unsupported destination when a provider client exists: **ShippingDestinationUnsupported / 409**.
- Missing recipient address while Tapin is absent: **ShippingPostalCodeRequired / 409**, not 503.
- Missing product weights while Tapin is absent: **ShippingProductWeightMissing / 409**, not 503.

The tests use the actual shipping application function, no live Tapin credentials, no Cookie reuse and no mutation of DB/checkout fixtures.

## Remaining launch gates

Provider-backed quotes and retries against a sanctioned Tapin/Tipax sandbox, city coverage, actual provider HTTP failure classification, guest recovery TTL approval, real PSP callback/refund reconciliation and incident response remain blocked. This is an error-precedence fix, not provider acceptance or Production launch clearance.
