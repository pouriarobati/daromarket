# Daromarket SMS template management — 2026-10-09

Status: **Admin, database, API, versioned templates, Kavenegar draft/approval integration implemented. Live customer notifications remain disabled pending actual credentials and an explicit outbound dispatch rollout.**

## Business model

The admin route is `/marketing/sms`, authorized with existing `content.read`, `content.edit`, `content.publish` permissions.

Six registered events: `customer_login`, `order_created`, `payment_confirmed`, `shipping_dispatched`, `order_delivered`, `back_in_stock`.

- Draft and published bodies are separate, so draft edits never change customer-facing content.
- Published revision is immutable in the revisions ledger; switching enabled state does not delete content.
- Every edit, publish, toggle, submit and approval sync is an audited versioned change (with a reason). `If-Match` prevents lost concurrent updates, and Admin POST/PUT requests require idempotency keys.
- Only whitelisted placeholders are accepted, all required placeholders must occur, and the template must be within provider length limits. No arbitrary template injection or user-supplied HTML execution.
- Data is stored in `sms_template`, `sms_template_revision`, `sms_delivery_log` (migration 0064). Existing orders and inventory are unchanged.
- Send history shows masked recipients only; the system does **not** yet write delivery rows until actual dispatch is built and switched on.

## Kavenegar verification

`GET /api/v1/admin/sms/provider-templates` queries `verify/templatelist` server-side and exposes only name, text and approvalStatus. Provider API credentials remain in backend environment, never in browser JSON.

`POST /api/v1/admin/sms/templates/customer_login/submit` uses `verify/addtemplate` with sourceType 0, SMS sendMethod 1, fallback disabled and conversion of `{otp}` to `%token`. Choose a **new unique template name** for changes so the approved active one is not overwritten.

`POST .../sync` queries the external provider and updates the draft's approval status from provider data. If the external text differs from the local draft, the local draft is treated as rejected. No administrator can manually override provider approval.

`POST .../publish` checks approval and exact matching text from Kavenegar **again** before activating the OTP template. The previously published approved template remains available while a newer draft is pending; the OTP service uses the published approved provider template. If no published override exists, configured OTP provider template is used.

**Failure isolation:** Kavenegar GET/POST request timeouts and provider errors fail closed. A request timed out after remote creation may be ambiguous; do not retry `addtemplate` blindly. Use the provider listing first. The admin operations currently call Kavenegar synchronously and within the authenticated command transaction; consider durable saga/operation state before high-volume production use.

## Deployment and manual readiness

1. Back up current databases, apply migration 0064 to development and isolated test, run fresh migration no-op.
2. Keep `DARO_SMS_PROVIDER` disabled until an authenticated, approved Kavenegar account, API key, sender, credit balance and verified template are in place.
3. Smoke-test template listing, draft edit, unauthorized mutation (403), If-Match (412/428), preview, history, approved and rejected provider status, publish and toggle.
4. Use a **test customer and approved phone** for the first real OTP; never include codes, full phone numbers or API keys in logs.
5. For real transactional delivery, add domain-event enqueuing, durable delivery/outbox processor, request idempotency at provider, retry limits, dead-letter and delivery reconciliation; use provider SMS Send `localid` to prevent duplicate delivery. Business consent/exclusion rules and compliant sender line must be established first.
6. Configure alerting on provider 424 (unapproved template), 418 (insufficient balance), timeouts, delivery failures and unexpected growth in costs.

## Important limitations (not silently shipped)

- No live API key present and no SMS has been sent.
- Sending on order/payment/shipping/restock events is **not enabled or wired yet**. Admin can configure and publish the templates, but this does not imply customer delivery. This protects customers from accidental bulk sends and unintended charges.
- No provider SMS delivery-status polling has been implemented.
- Admin test-send to arbitrary phone is intentionally not exposed until audit/cost/rate controls exist.
- Template creation uses Kavenegar `verify/addtemplate`; editing an existing approved provider template in place is intentionally avoided to preserve the active OTP flow.
- No production deployment or remote git push performed.

Official documentation: https://kavenegar.com/rest.html
