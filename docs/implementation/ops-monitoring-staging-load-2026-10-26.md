# Operations follow-up: alert delivery and staging HTTP load

Status: implemented and testable in local; production alert routing and real staging capacity sign-off require infrastructure and operator choices.

## Alerting

`pnpm monitor:alerts` probes API readiness, Storefront and Admin via **read-only GET**. The default target is local ports 3100/3000/4173. Two consecutive probe failures create one `critical/down` event; the next success produces one `info/recovered` event. Transition counters persist across scheduled invocations under ignored `.local/monitoring/ops-alert-state.json`; events append to `.local/monitoring/alerts.jsonl`. No customers, cookies, authorization headers, response bodies or secrets are stored in events.

Optional outbound delivery (owner decision 2026-10-26: **Kavenegar SMS for urgent alerts; no Telegram or email**):

- `DARO_OPS_ALERT_CHANNEL=kavenegar` explicitly enables **production-only** alert delivery. Set `DARO_OPS_ALERT_SMS_RECIPIENTS` to one or two Iranian mobiles, and `DARO_OPS_KAVENEGAR_API_KEY` from a secret manager (or reuse existing `DARO_KAVENEGAR_API_KEY` when the same isolated account is intentionally shared). Optional: `DARO_OPS_KAVENEGAR_SENDER` or existing `DARO_KAVENEGAR_SENDER`. Never store keys or recipient phone numbers in Git.
- Only `critical/down` outages are sent (after **two** consecutive failures). Recovery stays in the local event log, not paid SMS. Short ASCII messages include only environment/component/status/UTC time, without customer or order data. Daily maximum `DARO_OPS_ALERT_SMS_DAILY_CAP` defaults to **10 recipient-messages**, hard upper bound **50**. Provider acceptance may incur per-recipient/per-segment charges; this is **not free**.
- A Kavenegar request is attempted **once**, with its attempt persisted _before_ the HTTP POST. A network timeout or rejection leaves a durable `unconfirmed-manual-review` entry; the monitor exits nonzero, but deliberately never resends an ambiguous SMS. A daily-cap breach similarly needs operator review. Inspect `.local/monitoring/ops-alert-state.json` and `alerts.jsonl` to investigate without exposing credentials.
- No live SMS is sent by default or on local/staging. A production-only monitor must also satisfy `DARO_OPS_MONITOR_CONFIRM=production-read-only` and explicitly configured HTTPS origins. The standalone scheduler still requires production hosting and secure environment configuration.
- `DARO_OPS_ALERT_CHANNEL=off` disables outbound alerts; `webhook` remains an opt-in compatibility integration. If `DARO_OPS_ALERT_CHANNEL` is unset, outbound delivery stays disabled **even when a historical webhook URL is present**, to prevent accidental Telegram/email forwarding. No Telegram/email integrations are active.
- `DARO_OPS_ALERT_WEBHOOK_URL` — **HTTPS** endpoint accepting a generic JSON `POST`; no external call occurs when absent.
- `DARO_OPS_ALERT_WEBHOOK_TOKEN` — optional Bearer token, loaded from protected environment/secrets storage; never commit values.
- **Webhook only:** failed generic-webhook deliveries retry on the next monitoring sample. **Kavenegar:** uncertain/failed attempts remain queued for manual review with no automatic resend. Non-zero process exit signals unresolved alerts to the scheduler; operator action is required if the queue fills. A file lock prevents overlapping invocations. Do not delete the state file during active monitoring.
- `DARO_OPS_MONITOR_SAMPLES`: 1–1440 (default 6); `DARO_OPS_MONITOR_INTERVAL_MS`: 1000–300000 (default 10000). Configure one supervised instance or non-overlapping scheduled runs, not both.
- `DARO_OPS_MONITOR_SCOPE=staging`: use `DARO_STAGING_CONFIRM=staging` plus the three `DARO_STAGING_*_ORIGIN` values. `DARO_STAGING_ALLOW_HTTP=true` permits loopback HTTP only.
- `DARO_OPS_MONITOR_SCOPE=production`: requires `DARO_OPS_MONITOR_CONFIRM=production-read-only` and three explicit HTTPS origins `DARO_OPS_API_ORIGIN`, `DARO_OPS_PUBLIC_ORIGIN`, `DARO_OPS_ADMIN_ORIGIN`. Enable after deployment and review, with a genuine off-site observer.

This is a **health-and-availability** monitor. Existing structured logging, OTLP metrics and `docs/deployment/observability-policy.json` define the wider latency, 5xx, outbox, worker and telemetry alerts. They still require a real collector, alert rules, paging destination and an operator rotation on hosting. No false claim of 24/7 monitoring is made while that deployment is absent.

## Safe staging load

`pnpm performance:http-staging` requires all of the following before it sends any measured traffic:

1. `DARO_STAGING_CONFIRM=staging` and `DARO_STAGING_LOAD_CONFIRM=READ_ONLY_STAGING`.
2. Three distinct `DARO_STAGING_PUBLIC_ORIGIN`, `DARO_STAGING_API_ORIGIN`, `DARO_STAGING_ADMIN_ORIGIN` URLs.
3. `DARO_STAGING_LOAD_ALLOWED_HOSTS` — exact comma-separated hostnames, with each target present. Production Daromarket hosts are forbidden even if allowlisted.
4. A healthy API readiness JSON response and `X-Robots-Tag: noindex` on both Storefront and Admin.

It then performs only anonymous GETs of navigation API, Storefront home and Admin shell. Redirects are never followed; no order, cart, payment, Tapin, Tipax, SMS or write endpoint is called. `DARO_STAGING_LOAD_REQUESTS`: 1–300 per scenario (default 30); `DARO_STAGING_LOAD_CONCURRENCY`: 1–8 (default 3); `DARO_STAGING_LOAD_TIMEOUT_MS`: 250–10000 (default 3000). Optional explicit performance budgets are `DARO_STAGING_LOAD_P95_BUDGET_MS` and `DARO_STAGING_LOAD_ERROR_BUDGET_PERCENT`; until both are set, verdict is `unscored` rather than an invented SLO pass.

Results go to ignored `.local/monitoring/staging-load-latest.json`, including response status distribution, p50/p95/p99, errors and throughput. Marked **not representative of production capacity**. Running against local for validation is possible with the existing local-only staging HTTP guard, but does not constitute staging capacity sign-off.

Acceptance: `node --test scripts/foundation/ops-alerts.test.mjs scripts/foundation/staging-performance.test.mjs` and an existing `pnpm performance:http-local` sample. The first real staged run must wait until separate staging infrastructure exists. Load testing any real public endpoint is deliberately not authorized here.

## Tapin weight policy (unchanged)

Do not register a real carrier shipment with missing, zero or invented product weight. Official Tapin V2 order creation currently documents `weight` and `package_weight` as required; invalid weight is a provider error. Tapin support must confirm an actual weightless draft registration flow and later edit capability **before** activating the merchant flow requested by the owner. The Daromarket order itself may remain paid/pending manual weight review meanwhile. This policy avoids irreversible carrier charges or invalid postage.
