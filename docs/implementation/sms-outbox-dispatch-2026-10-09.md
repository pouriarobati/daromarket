# SMS Outbox and controlled Kavenegar delivery — 2026-10-09

## Status and rollout

Code paths are implemented; **real sending remains off unless explicitly enabled**.
Admin: `/marketing/sms`; new `POST /api/v1/admin/sms/test-send` requires staff `content.publish`, CSRF, command idempotency, confirmed UI action and a reason. API never accepts a phone number from the browser.

Runtime configuration (**private Backend and Worker secrets only, not committed**):

```dotenv
DARO_SMS_PROVIDER=kavenegar
DARO_KAVENEGAR_API_KEY=<set-in-secret-manager>
DARO_KAVENEGAR_OTP_TEMPLATE=<approved-template>
DARO_KAVENEGAR_SENDER=<approved-line>
DARO_SMS_OUTBOUND_ENABLED=false
DARO_SMS_TEST_RECIPIENT=09XXXXXXXXX
DARO_SMS_DAILY_CAP=100
DARO_SMS_MAX_ATTEMPTS=1
```

The outbound gate defaults to **false**, and `true` is rejected unless the Kavenegar provider and approved sender line have been configured. OTP mode is independently controlled. Choose the explicitly authorized test recipient first; do not copy an arbitrary customer's mobile number into the test configuration. Never publish API key, full recipient or real OTP to log/CI/Git.

## Transactional producers and version semantics

| Event | Source | Insert point |
| --- | --- | --- |
| `order_created` | Order | Checkout order creation, within transaction |
| `payment_confirmed` | Payment | Capture success, excluding reconciliation-required payments |
| `shipping_dispatched` | Shipment Event | Manual or Tapin `shipped` transition |
| `order_delivered` | Shipment Event | Manual or Tapin `delivered` transition |
| `back_in_stock` | Opt-in subscription | Ready transition with verified phone |
| Test | Admin | Explicit staff request; configured test recipient only |

A row is persisted only if the exact SMS template is **published and enabled**. Unique `dedupe_key` prevents duplicate queue entries from repeated owner commands or provider webhooks, and `body_snapshot`/published revision prevent draft edits from changing already queued content. Delivery records store only recipient hint (last 4 digits) rather than the mobile or secret. The recipient is looked up from the Order snapshot or verified Customer profile at send time. Test recipients are read exclusively from the Backend environment.

## Delivery, safe failure and reconciliation

- Worker claims at most five due rows per 30s using `SKIP LOCKED`, a database daily cap lock and an explicit throttle. Queue expires unsent messages after 24h to prevent backlog replay following later activation.
- Each claim has a provider numeric `localid` and is marked `sending` *before* network IO. Success records provider `messageid`. A missing/ambiguous response goes to `unknown`, **never automatically resent**. This is intentional to avoid double-charge/double-delivery after a timeout; Kavenegar localid is correlation, not an unconditional exactly-once guarantee.
- A restart converts interrupted `sending` to `unknown` after 90s. The worker polls `sms/statuslocalmessageid` to reconcile `accepted` and `unknown` up to 12 checks within seven days. `delivered` is reported only when explicitly confirmed by the provider; otherwise the state remains accepted/unknown/failed.
- Invalid or missing contact and stale/disabled templates produce safe failure codes without exposing private data. No provider call occurs if the feature gate is disabled.
- Outbound send attempts default to 1; limited retry applies to read-only status lookups. A manual investigation is required for ambiguous outcomes.
- `sms_delivery_log` remains the audit source for delivery lifecycle; `sms_template_revision` and `audit_log` capture configuration actions.

## Pre-production acceptance

1. Check DB backup and deploy migration 0065 on development/test/staging/production under approved migrator role, verify runtime grants.
2. Validate Admin 401/403/412 and producer idempotency, full integration tests, readiness of API + Worker + Admin.
3. Configure official Kavenegar key, sender, approved OTP template, sufficient credit and allowlisted test recipient **privately**.
4. Enable `DARO_SMS_OUTBOUND_ENABLED=true` in staging only, publish and activate one transactional template, issue one test from Admin, verify provider receipt and status poll, including duplicate/race safeguards.
5. Confirm opt-in and unsubscribe requirements (especially back-in-stock). Start production with tiny daily cap and one transactional event; increase only after observed delivery/cost checks and an explicit operator go-ahead.
6. Monitor unknown/failed queue counts, rate limit/credit errors, unexpected costs, status check failures, and operations jobs. Do not retry unknown sends blindly.

**External provider live smoke cannot complete without approved credentials and the explicit allowlisted phone**. This status must not be relabeled as “live production SMS active.” Push/merge of source code does not enable the feature flag automatically.
