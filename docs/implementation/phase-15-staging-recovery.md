# Phase 15 Staging Smoke / Recovery Rehearsal

Status: **Complete (PASS) for staging/recovery tooling; real staging execution remains environment-gated.**

## Decision and scope

Post-14 review leaves Cart/Checkout, broader facets and production cutover blocked by unresolved owner policy. The deployment architecture already requires staging health/smoke/backup-readiness checks before promotion, so Phase 15 implements those executable gates without selecting a provider or touching production.

Delivered tooling:

- `pnpm staging:smoke` — GET-only validation of an explicitly confirmed staging target;
- `pnpm recovery:rehearsal` — isolated local/test PostgreSQL dump→restore verification;
- phase-specific tests and preservation validator.

No deployment, DNS, CDN, secret-store, production database or production backup action is performed.

## Staging smoke contract

The staging command requires three explicit, distinct origins: public Storefront, API and Admin. HTTPS is mandatory; HTTP is accepted only when explicitly enabled for localhost/127.0.0.1 test harnesses.

`DARO_STAGING_CONFIRM=staging` is mandatory so an arbitrary environment cannot be probed accidentally. An optional authorization header may be supplied through `DARO_STAGING_SMOKE_AUTHORIZATION`; its value is never printed.
The smoke performs only safe GET requests:

- API liveness and readiness must return `{status:"ok"}`;
- Storefront root must return 200 and carry `X-Robots-Tag: noindex`;
- Admin root must return 200 and carry `X-Robots-Tag: noindex`;
- `robots.txt` and `sitemap.xml` must return the expected content types;
- `/sitemap_index.xml` must be one-hop 308 to the canonical `/sitemap.xml`.

The noindex requirement is a staging safety requirement, not a substitute for access control. Ingress authentication remains separately required by the deployment architecture.

## Recovery rehearsal contract

The recovery command is deliberately hard-bound to the repository's local `postgres-test` container and `.local/provision.json`. It does not accept a database URL or remote host from the caller.

It:

1. captures critical row counts from `daromarket_test`;
2. creates a PostgreSQL custom-format dump inside the local test container;
3. creates a uniquely named `daromarket_rehearsal_<pid>` database;
4. restores the dump with ownership/privilege replay disabled;
5. compares critical Product/route/audit/outbox/inventory row counts;
6. verifies PostgreSQL 18, `pg_trgm`, pg-boss schema presence and validated foreign keys;
7. force-drops the rehearsal DB and deletes the temporary dump in `finally` cleanup.

Measured local restore time is evidence only; it is not an approved RTO/RPO.

## Safety boundaries

- source database is fixed to local `daromarket_test`;
- restore target must match the closed `daromarket_rehearsal_<pid>` pattern;
- no production DSN/env input is accepted by the recovery command;
- staging smoke is GET-only and does not submit forms, mutate commerce data or provision identities;
- no secret values are logged;
- no RPO/RTO, retention, geography or provider capability is invented.

## Explicit exclusions

- actual staging deployment or ingress configuration;
- production backup creation or restore;
- WAL/PITR rehearsal against a real provider;
- payment/SMS sandbox transaction flows;
- production Search Console/crawler observation;
- resolution of Q-INF-01/Q-INF-02 or any Class-D owner question;
- Cart/Checkout/Payment activation.

## Validation summary

Three staging harness tests pass, including fail-closed noindex behavior. The real local/test PostgreSQL recovery rehearsal passes dump→restore verification and cleanup. Full repository boundaries/audit/static checks remain required before commit.

See [Phase 15 validation](../testing/phase-15-validation.md).
