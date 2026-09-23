# Phase 14 Validation

Status: **PASS for launch-preflight tooling; production launch assertion remains intentionally BLOCKED.**

Baseline: `b283943` (completed Phase 13 migration preparation).

## Static preflight

Executed with pinned Node 24.21.0 / pnpm 12.3.4:

```text
pnpm launch:preflight
```

Result: PASS. The repository gate verifies pinned runtime/package manager, digest-pinned production Node images, non-root runtime users, required environment inventory, Technical SEO routes and the 89-row redirect register.

It also compares `docs/deployment/launch-blockers.json` against every Class-D row in the current Phase 03.5 question disposition. Eight blockers are synchronized.

## Production-environment contract

A synthetic production configuration was supplied only to the validation process; no production secret or network endpoint was used.

```text
pnpm launch:preflight -- --environment
```

Result: PASS. The command builds the API artifact and validates production TLS/origins/release/telemetry/security boundaries without connecting to dependencies.

## Application/security gates

Executed:

```text
pnpm --filter @daromarket/api lint
pnpm --filter @daromarket/api typecheck
pnpm --filter @daromarket/api test
```

Result: PASS. API tests: **11/11**.

New coverage verifies that lookup/encryption identity keys must be distinct, a valid synthetic production environment is accepted, and development mode, local release identity, disabled telemetry, shared Admin/public origin, disabled DB TLS and runtime migration credentials fail closed.

## Production OCI artifacts

Built directly from the checked-in Dockerfile:

```text
docker build -f infrastructure/Dockerfile --target backend -t daromarket-phase14-backend .
docker build -f infrastructure/Dockerfile --target storefront -t daromarket-phase14-storefront .
docker build -f infrastructure/Dockerfile --target admin -t daromarket-phase14-admin .
```

Result: PASS. All three targets built from the exact digest-pinned Node 24.21.0 base and frozen pnpm install.
Image inspection reports `User=node` for backend, Storefront and Admin. Backend entrypoint remains `node dist/main.js` with `api` as the default command; worker uses the same artifact with a different command.

## Launch assertion

Executed:

```text
pnpm launch:preflight -- --assert-launchable
```

Result: **expected BLOCKED**. The command reports:

`Q-COM-01, Q-INV-01, Q-FUL-02, Q-SEO-01, Q-SEO-02, Q-CON-01, Q-INF-01, Q-INF-02`

This non-zero result is required until the authoritative owners close those production gates and the blocker registry/source disposition are updated together.

## Full repository / Linux validation

A local Windows `pnpm check` reaches all static, type, unit, integration, migration and production-build gates, then cannot launch the pinned Playwright Chromium because that local browser binary is unavailable. This is the previously documented workstation limitation, not a code regression.

The pinned Linux validation image was therefore built and run:

```text
docker build -f infrastructure/Dockerfile --target validation -t daromarket-phase14-validation .
docker run --rm --network daromarket-foundation_default --mount "type=bind,source=<repo>/.local,target=/workspace/.local,readonly" daromarket-phase14-validation
```

Inside Linux, contract/boundary/type/unit/integration/migration/build gates pass and the real Chromium **153.0.8010.12** E2E passes. The repository-wide formatter then reports the same 14 historical baseline files as unformatted. A baseline comparison against `b283943` confirms all 14 have zero Phase 14 diff; changing them here would violate the frozen Phase 14 scope.

Audit was executed separately and reports no known vulnerabilities. Phase-specific changed files pass Prettier and `git diff --check`.

## Preservation / final gate

Reproduce with:

```text
node scripts/foundation/boundaries.mjs
pnpm audit
python scripts/validate-phase14.py
git diff --check
```

## Limits

- Phase 14 proves preflight tooling and local artifact buildability, not production deployment.
- No real production environment file, secret, host, database, S3 account or telemetry collector was supplied.
- Q-INF-01 still blocks provider sizing, SLO/RPO/RTO, geography and retention commitments.
- Q-INF-02 still blocks real-data migration/import readiness.
- Class-D legal/content/inventory/SEO owner decisions remain open.
- Staging smoke, backup restore rehearsal, production ingress/host redirects, Search Console and crawler observation remain later cutover work.
