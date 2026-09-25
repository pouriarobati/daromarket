# Phase 44 — Deployment, Monitoring & Observability

Status: implemented as a provider-neutral production operations contract.

## Release flow

1. Build immutable backend, worker, Storefront and Admin images from one Git SHA.
2. Run security, observability and launch preflights; launch remains blocked while Class-D gates are open.
3. Verify a database backup, then run forward-only migrations as a one-shot release task.
4. Roll API and worker first; require liveness/readiness and OTLP telemetry.
5. Roll Storefront and Admin only after backend readiness is stable.
6. Run production smoke with explicit production confirmation and HTTPS origins.
7. Observe errors, latency, outbox age and queue failures before declaring success.

## Rollback

Application images may roll back to the previous known-good Git SHA. Database migrations are forward-only; never run a destructive downgrade. Use a forward corrective migration for schema issues. Preserve payment and refund idempotency during retries.

## Observability

Structured JSON logs include service, release, environment, requestId and traceId. API and worker export OTLP traces and metrics when telemetry is enabled. SLO and alert policy lives in docs/deployment/observability-policy.json.

Critical signals: readiness failures, 5xx ratio, p95 latency, outbox delivery age, QueueError logs and missing telemetry.

## Incident response

Identify active release and affected service, correlate requestId/traceId, stop risky rollout activity, protect payment/order idempotency, prefer application rollback over database downgrade, capture a timeline, then ship a forward fix.

## Verification

pnpm observability:preflight
pnpm launch:preflight -- --assert-launchable
pnpm production:smoke
pnpm recovery:rehearsal
