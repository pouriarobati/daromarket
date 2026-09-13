# 0021 - Phase 04 supporting foundation tooling

Status: Accepted within Phase04 foundation authorization after the compatibility spike; not a replacement of ADR0001-0020.
Date: 2026-09-12.

## Context

The [stack extraction](../implementation/phase-04-stack-manifest.md) explicitly marks Architecture Decision Missing for tools whose required capability was approved but implementation was unnamed. The Phase04 brief authorizes establishing those foundations. No implicit historical ADR approval is claimed.

## Candidate decision and alternatives

Use Node's built-in test runner after TypeScript compilation for unit/API/integration tests, with React server-render and browser smoke for component foundations; Playwright for actual browser E2E. This avoids adding a second transpilation/runtime to test an ESM backend. Vitest is a valid alternative but is unnecessary for the small foundation tests; revisit for actual component interaction needs.

Use ESLint with typescript-eslint type-aware checks and Prettier; a repository import-graph checker enforces approved ownership and env boundaries. Use existing Node JSON output for a bounded allowlisted server logger shared privately by API/worker, without an additional logging framework.

Use AWS SDK v3 S3 protocol client behind backend-private storage configuration; this selects a maintained SDK, not AWS as production provider. Use Garage 2.4.1 for local development only: its first-party release index dates that stable release 2026-09-08, and its single-node/default-bucket startup provides reproducible S3 protocol testing. This is not a production provider or redundancy decision. Garage's internal metadata implementation does not become application persistence. No media workflow is implemented.

Use repository-native commands as portable CI contract, with a minimal GitHub Actions wrapper if compatible; no remote, cloud account or deployment is configured. .node-version, exact engines/packageManager, pinned images and Docker Compose specify local/tooling versions. Kysely's built-in Migrator implements already approved controlled migrations; no additional ORM/migration platform.

## Acceptance and consequences

Candidate tools become accepted only with the [compatibility matrix](../implementation/technology-compatibility.md) evidence. Test DB credentials and queue initialization are separate from runtime credentials; no runtime DDL. No business/identity/presentation package proliferation. A demonstrated failure is recorded, not hidden by replacing the approved compiler/framework. Exact adopted versions and final acceptance are recorded in the matrix and Phase04 validation.

Acceptance evidence: Windows/Linux full graph compilation, production rendering, technical integration and lint tests passed. Adopt the exact package/image pins in the matrix. Use the official Playwright image with explicitly pinned application Node24.21 for reproducible browser execution; local installed Chrome is an optional additional check. Application artifacts must never inherit the image default Node24.20. The final GitHub Actions wrapper runs portable repository commands and configures no remote/deployment.
