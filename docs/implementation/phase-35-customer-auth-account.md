# Phase 35 — Customer Authentication & Account

Status: implemented.

## Scope

- Iran mobile OTP authentication with normalized mobile identifiers.
- Hashed OTP challenges, bounded retries, expiry, resend rate limiting and one-time consumption.
- Durable customer sessions with absolute and idle expiry plus revocation.
- Production OTP delivery via HTTPS bearer-authenticated webhook; production configuration fails closed without a provider.
- Customer profile editing and marketing-consent storage.
- Durable customer addresses with optimistic concurrency and one-default-address rule.
- Customer order history backed by the Order domain.
- Storefront /login and /account surfaces with profile, address, order and logout flows.
- Checkout can attach authenticated customers without removing guest checkout.

## Validation

- API typecheck: pass.
- Storefront typecheck/build: pass.
- Contract check: pass.
- Integration suite: 9/9 pass.
- Migration validator: pass.
