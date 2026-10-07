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

The current compatible `pg-boss` release remains `12.19.1`. A raw grouped dependency update must not silently change queue/runtime behavior without its own compatibility review.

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
