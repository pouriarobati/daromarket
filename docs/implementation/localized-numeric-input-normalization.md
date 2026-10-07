# Localized Numeric Input Normalization

Status: **Implemented**

## Scope

SF-BL-060 establishes one canonical normalization boundary for Iranian mobile numbers and OTP input across Customer Authentication, Checkout and saved delivery addresses.

## Contract

Accepted decimal digit sets:

- ASCII: 0-9
- Persian: ۰-۹
- Arabic-Indic: ٠-٩

All supported localized digits are converted to ASCII before semantic validation or hashing.

## Mobile numbers

The shared `normalizeIranMobile` helper:

- removes supported spacing/parentheses/hyphens,
- accepts local `09xxxxxxxxx`,
- accepts `+98xxxxxxxxxx`, `0098xxxxxxxxxx` and 12-digit `98xxxxxxxxxx` forms,
- canonicalizes storage to `09xxxxxxxxx`,
- rejects malformed or non-Iranian mobile shapes after normalization.

Customer OTP issuance, Checkout guest phone and Customer Address recipient phone now use the same implementation.

## OTP

OTP verification normalizes Persian and Arabic-Indic digits before hashing and requires exactly six decimal digits afterwards.

The OpenAPI request schema accepts the same three digit sets, while generated/development OTP values remain canonical ASCII.

## Security

Normalization does not relax retry, expiry, rate-limit or session rules. OTP values are not logged by this change.

## Validation

- API lint and typecheck pass.
- API unit suite passes 61/61, including localized digit equivalence and malformed-input rejection.
- Customer/Auth PostgreSQL integration tests pass 3/3, including Persian mobile issuance, Persian OTP verification and Arabic-Indic address recipient phone canonicalization.
- A separate pre-existing Catalog Data Quality query currently exceeds the test statement timeout; it is tracked/fixed independently and is not caused by this normalization path.
