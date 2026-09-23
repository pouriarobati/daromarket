# Phase 15 Validation

Status: **PASS for staging/recovery tooling; real staging target not executed in this phase.**

Baseline: `ee4ea63` (completed Phase 14 launch preflight).

## Staging smoke harness

Executed with pinned Node 24.21.0:

```text
node --test scripts/foundation/staging-smoke.test.mjs
```

Result: **3/3 PASS**.

Coverage verifies explicit staging confirmation, distinct HTTPS origins, localhost-only HTTP escape for test harnesses, GET-only requests, API live/ready checks, Storefront/Admin `X-Robots-Tag: noindex`, sitemap content types and one-hop sitemap-index redirect behavior.

No real staging origins or credentials were supplied, so this validates the harness contract rather than claiming a staging deployment passed.

## Local recovery rehearsal

Executed against the checked-in local PostgreSQL test service:

```text
node scripts/foundation/recovery-rehearsal.mjs
```

Result: PASS. Latest run completed isolated dump→restore verification in about **1.9 seconds** on the local workstation.

The rehearsal:

- reads only the generated local test superuser credential from `.local/provision.json`;
- dumps `daromarket_test` in custom format;
- restores into a temporary `daromarket_rehearsal_<pid>` database;
- compares Product, route, audit, outbox and inventory movement counts;
- verifies PostgreSQL 18, `pg_trgm`, pg-boss schema presence and validated foreign keys;
- removes both the temporary database and dump even when verification fails.

This timing is not a production RTO/RPO claim and does not exercise WAL/PITR or provider backup APIs.

## Final repository gates

Reproduce with:

```text
pnpm contracts:check
pnpm --filter @daromarket/api lint
pnpm --filter @daromarket/api typecheck
pnpm --filter @daromarket/api test
node scripts/foundation/boundaries.mjs
pnpm audit
python scripts/validate-phase15.py
git diff --check
```

## Deployment-time command

When a real staging environment exists, operators must supply explicit staging origins and run:

```text
DARO_STAGING_CONFIRM=staging \
DARO_STAGING_PUBLIC_ORIGIN=https://... \
DARO_STAGING_API_ORIGIN=https://... \
DARO_STAGING_ADMIN_ORIGIN=https://... \
pnpm staging:smoke
```

Any ingress authorization token is supplied only through `DARO_STAGING_SMOKE_AUTHORIZATION` and must not be committed.

## Limits

- No actual staging, production, DNS, CDN, ingress or secret-store mutation occurred.
- Staging noindex/access-control configuration still has to be applied by the selected deployment platform.
- Recovery rehearsal is local/test dump/restore only; Q-INF-01 still blocks approved RPO/RTO/retention/geography.
- Q-INF-02 still blocks controlled real-data migration rehearsal.
- Payment/message provider sandbox and production callback checks remain gated.
