# pg-boss upgrade plan (2026-10-23)

Status: **Plan; not started.** Follows the 2026-10-07 [dependency review](dependency-review-2026-10-07.md#pg-boss-12191), which rejected `12.36.0`. Dependabot ignores `pg-boss` (`.github/dependabot.yml`); `pnpm audit` in CI still fails on any pg-boss advisory.

## Current and target

|                     | Version   | Queue schema |
| ------------------- | --------- | ------------ |
| Current             | `12.19.1` | 31           |
| Latest (2026-10-13) | `12.38.0` | 46           |

The jump applies 15 queue-schema migrations (32–46). Upstream notes list, among others: an ordered-index fetch and deprecation of `priority`/`orderByCreatedOn` (40), batched maintenance and expiry instead of one long transaction (46), instance registration and queue statistics (44), and shutdown, singleton-fetch and scheduling fixes (45, 12.37.1).

## Blocker: upstream type declarations (verified 2026-10-23)

In a throwaway worktree, `12.38.0` installed and passed the supply-chain lockfile policy, but the repository typecheck failed inside pg-boss's own declarations: `manager.d.ts`, `notifier.d.ts`, `timekeeper.d.ts`, `attorney.d.ts`, `bam.d.ts` and `boss.d.ts` reference `types.ResolvedConstructorOptions`, which `dist/types.d.ts` does not export (TS2724). This is the same defect that blocked `12.36.0`. The shared TypeScript base sets `skipLibCheck: false` on purpose. No upstream issue mentions `ResolvedConstructorOptions` (GitHub search, 2026-10-23).

Options:

1. **Report upstream and wait for a fixed release** (recommended). No local code to maintain.
2. Ship a one-line `pnpm patch` that exports the missing type. This keeps the type gate, but the patch must be re-checked on every pg-boss update.
3. Turn on `skipLibCheck`. Not recommended: it weakens type checking for every dependency to work around one.

## How Daromarket uses pg-boss

Small surface: one queue (`product-slice`, `apps/api/src/foundation/outbox.ts`) carrying outbox deliveries via `send(..., { retryLimit: 0, expireInSeconds: 900 })` and `work()`, plus `start()`/`stop()` in the worker (`apps/api/src/worker.ts`). Runtime instances use `migrate: false`, `createSchema: false`, `supervise: false`, `schedule: false`; only `prepareQueueSchema` (`apps/api/src/foundation/jobs.ts`, run from the CLI) migrates. Deprecated options are not used.

## Behaviour to decide or preserve

- **OpenTelemetry:** from `12.36.0`, pg-boss creates spans and metrics via `@opentelemetry/api` as soon as a provider is registered. The API registers its own `NodeTracerProvider`/`MeterProvider` (`apps/api/src/foundation/telemetry.ts`). Pass `openTelemetry: { enabled: false }` to keep today's telemetry unchanged, or adopt pg-boss spans deliberately (check cardinality and personal data in attributes first). `@opentelemetry/api` becomes a peer dependency.
- **Exact schema check:** `checkReadiness` (`apps/api/src/foundation/database.ts`) requires `pgboss.version` to equal the installed package's schema. API and worker must therefore move to the new package in the same release as the migration. An old process fails readiness against schema 46.
- **Privileges:** the CLI grants the runtime role DML on all `pgboss` tables and sets default privileges. Check that tables created by migrations 32–46 (for example instance registration) are covered when the migration runs as the migration role.
- **Rollback:** pg-boss migrations are forward-only. Rollback means restoring the database from the pre-migration backup/PITR point, not running an older package.

## Timing

Daromarket is not live yet (production is still WordPress), so there is no production queue data to migrate. Upgrading **before go-live** is the cheapest point: the migration then only runs on development, test and staging databases.

## Steps once a type-clean release exists

1. Pin the version exactly in `apps/api/package.json`, refresh the lockfile, and pass the supply-chain policy and full typecheck/lint.
2. Set `openTelemetry: { enabled: false }` (or the chosen telemetry decision) in both constructors in `jobs.ts`.
3. In an isolated database, migrate an existing schema-31 queue with pending and failed jobs to 46 (`validate-migrations` style), then confirm the jobs are still processed and the runtime role's privileges cover the new tables.
4. Run the full integration suite (outbox relay/worker, retention, worker monitoring), worker shutdown with an in-flight job, and the E2E.
5. Update `docs/maintenance/dependency-review-*.md`, remove the Dependabot ignore only if updates should flow again, and record the schema version in this plan.

Estimated effort after step 1 is unblocked: about one working day.
