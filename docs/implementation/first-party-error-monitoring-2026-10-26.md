# First-party Error Monitoring — 2026-10-26

## Scope and ownership

The Observability/Analytics domain owns `operational_error_event`, not Order, Payment or Audit. It is a **diagnostic event log**, not an authoritative business ledger. The Admin page `/operations/errors` is available only with `audit.read`. API contracts are generated from OpenAPI.

Sources:
- API errors: non-blocking, capped ingestion of HTTP 5xx and selected commerce-stage 4xx responses, including request ID and OTel trace ID. A failed telemetry insert never fails the original customer request.
- Storefront: bounded browser `error` and `unhandledrejection` reporting, max 10 per mounted page, with server-side rate limiting.
- Admin: browser exceptions and rejected promises while logged in. Session authorization and CSRF still apply.

## Collected data

Event ID (for idempotency), source, allowlisted category/code, coarse route class, device class, immutable release label, hashed fingerprint, safe request/trace identifiers where available, HTTP status (API only), received-at timestamp. The dashboard groups by fingerprint and reports occurrences/first-seen/last-seen, including 1-, 7- and 30-day filtering by source.

The data **does not include** URL paths or query strings, full stack traces, JS error messages, product/health intent, search terms, form contents, cart contents, phone/email, cookies, tokens, IP addresses or user IDs. This deliberately limits diagnostic precision; use the opaque request/trace ID to consult separately protected server logs. A group count is not a count of unique customers.

## Operations / failure conditions

- The existing `retention:preview` / `retention:cleanup` workflow now includes `errors` with the configured analytics retention period. Deletion is bounded and audited by the existing retention runner. It must be **scheduled** in production with valid retention environment values; code alone does not schedule it.
- DB insert is best-effort for HTTP observations and limited to 16 concurrent observations per API process. A collector failure emits `ErrorMonitoringWriteFailed` in safe structured logs without blocking checkout.
- Browser collection is best-effort; offline clients, early crashes, blocked JavaScript, or sessions that never report can be absent.
- The Admin report is limited to 75 recent issue groups for bounded queries. Do not interpret it as an exhaustive data export.
- The current dashboard is operational visibility, **not** proof that on-call alert delivery is active. Existing OTLP/error-rate alert rules require an actual collector, sink, routing setup and alert delivery drill.
- Test ingestion only in an isolated migration-validation schema or explicitly designated test database; never use a live checkout to generate synthetic failures.

## Follow-up enhancements requiring explicit privacy review

Alert routing, richer sampled trace exploration, category-level failure funnels, provider-specific safe reason codes, per-version regression comparison, stricter report pagination, source quotas, and operation-level SLO burn rates. Client raw stack/message capture is intentionally excluded.
