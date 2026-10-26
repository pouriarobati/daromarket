# Local health monitoring and bounded HTTP load (2026-10-26)

Status: local-only tooling, **not** production alert delivery or an approved SLO/capacity result.

## Monitor

Run from the repository root: `pnpm monitor:local`.

The script performs only unauthenticated GETs to three fixed loopback endpoints:

- `http://127.0.0.1:3100/api/v1/health/ready`
- `http://127.0.0.1:3000/`
- `http://127.0.0.1:4173/`

It samples six times, 10 seconds apart by default. Two consecutive failures produce a `critical` down alert; the first successful response after that produces a recovery alert. Transitions are appended to ignored `.local/monitoring/alerts.jsonl`, without request headers, bodies, cookies, query strings or customer identifiers. Console output includes sampled status codes. `DARO_MONITOR_SAMPLES` (1–60) and `DARO_MONITOR_INTERVAL_MS` (1000–60000) adjust bounded execution. The script does **not** keep running after the configured samples; persistent scheduling and external notification recipients remain an explicit production-operations decision.

## HTTP load

Run `pnpm performance:http-local`. Defaults: 30 GET requests, concurrency 3, 3-second request timeout and the API readiness route. All target addresses must use HTTP loopback, and paths must be one of `/`, `/api/v1/health/live`, `/api/v1/health/ready`, `/api/v1/storefront/navigation`. Redirects are not followed. The harness never sends authentication or mutation requests.

Inputs: `DARO_LOAD_ORIGIN`, `DARO_LOAD_PATH`, `DARO_LOAD_REQUESTS` (1–300), `DARO_LOAD_CONCURRENCY` (1–8), `DARO_LOAD_TIMEOUT_MS` (250–10000). Optional budgets: `DARO_LOAD_P95_BUDGET_MS` and `DARO_LOAD_ERROR_BUDGET_PERCENT` (both required for a scored verdict). The JSON report at `.local/monitoring/http-load-latest.json` contains p50/p95/p99, request rate, HTTP status counts, and an explicit `representativeOfProduction:false` marker. Never interpret lab numbers as a production SLO signoff.

## Acceptance and limitations

`node --test scripts/foundation/local-reliability.test.mjs` exercises loopback-only validation, deterministic alerts and bounded GET load without following redirects. The local monitor and load harness complement, but do not replace, OTLP metric collection, production Alertmanager/notification routing, on-call policies, realistic concurrent checkout traffic, or the separately approved recovery/load testing gate `Q-INF-01`. No real PSP or Tapin calls are made.
