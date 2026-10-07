# Dependency Maintenance Review — 2026-10-07

Status: **Reviewed on current main baseline**

This review reconciles the dependency-maintenance items identified by the 2026-10-05 backlog review with the versions actually accepted on the current `main` branch. Raw Dependabot branches are not treated as merge candidates by default; each update is compatibility- and security-gated against the production toolchain.

## Accepted on main

### anchore/sbom-action 0.24.3

- The Security workflow is pinned to the reviewed v0.24.3 commit.
- This is CI-only and does not change application runtime behavior.

### Prettier 3.9.9

- Current root version: `3.9.9`.
- Repository format validation passes.

### typescript-eslint 8.71.1

- Current root/tooling version: `8.71.1`.
- This supersedes the earlier 8.71.0 maintenance candidate.
- Workspace graph, lint/typecheck and the full validation suite pass on the Node 24 toolchain.

### Vite 8.3.2

- Current Admin version: `8.3.2`.
- Admin unit tests and production build pass.

### lucide-react 1.52.0

- Current Admin version: `1.52.0`.
- The dependency is already represented by the current lockfile and validated Admin build.

## Intentionally retained / deferred

### @types/node 24.13.4

The project remains on the Node 24 type line to match the pinned Node 24.21.0 runtime/toolchain. The previously proposed Node 26 type upgrade is not accepted as an isolated maintenance change.

### pg-boss 12.19.1

The current compatible `pg-boss` release remains `12.19.1`.

The fresh Dependabot candidate `12.36.0` was reviewed independently on 2026-10-07 and rejected before merge:

- its official release changes the pg-boss database schema to version 44, adds instance/queue-stat fields and enables pg-boss OpenTelemetry automatically when an application SDK is already present unless explicitly disabled;
- Daromarket already owns its queue telemetry and explicitly fixes `application_name`, while runtime workers run with `migrate: false`, so any future queue upgrade must preserve those boundaries deliberately;
- exact installation of `12.36.0` passed the repository supply-chain lockfile policy and API lint, but API TypeScript validation failed inside pg-boss's own declarations because several declaration files import `ResolvedConstructorOptions` from `dist/types` although that symbol is not exported;
- because the candidate does not pass the project's type-safety gate, migration/runtime testing is intentionally not used to override that failure and the candidate is not merged;
- upstream `12.37.0` was released after `12.36.0` with schema version 45 and additional shutdown/race/scheduling fixes, so `12.36.0` should not be treated as a preferred stepping-stone.

A future pg-boss upgrade requires a separately reviewed version that first passes TypeScript validation, then isolated queue-schema migration, retry/outbox/worker integration, shutdown, observability and rollback/recovery checks.

## Current validation evidence

On the current `main` baseline:

- exact dependency pins and workspace/environment-boundary checks pass;
- clean install / supply-chain lockfile validation passes;
- API tests pass 69/69;
- Storefront tests pass 92/92;
- Admin tests pass 13/13;
- database integration tests pass 28/28 with migration replay validation;
- Storefront and Admin production builds pass;
- browser E2E and accessibility checks pass;
- Prettier passes;
- dependency audit reports no known vulnerabilities;
- static launch preflight passes while correctly retaining the eight unresolved Class-D owner/provider/business/environment blockers.

Dependency maintenance therefore has no unreviewed owner-independent queue at this checkpoint. Future dependency updates remain individually compatibility-gated.
