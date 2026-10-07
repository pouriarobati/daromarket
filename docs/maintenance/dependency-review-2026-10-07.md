# Dependency Maintenance Review — 2026-10-07

Status: **Reviewed on current main baseline**

This review closes the six dependency-maintenance items called out by the 2026-10-05 backlog reconciliation without blindly merging stale Dependabot lockfiles.

## Accepted

### anchore/sbom-action 0.24.3

- Updated the pinned GitHub Action commit from v0.24.2 to v0.24.3.
- Repository integrity and `git diff --check` pass.
- No application/runtime dependency changes.

### Prettier 3.9.9

- Updated from 3.9.6 to 3.9.9.
- `pnpm format:check` passes across the repository.
- Repository integrity passes.

### typescript-eslint 8.71.0

- Updated from 8.70.0 to 8.71.0 while retaining the current Prettier update.
- Supply-chain lockfile validation passes.
- Full workspace lint passes.
- Full workspace typecheck passes.

### Vite 8.3.2

- Updated Admin from 8.3.0 to 8.3.2.
- Supply-chain lockfile validation passes.
- Admin lint and typecheck pass.
- Admin tests pass 13/13.
- Admin production build passes with the main entry at 445.94 kB before gzip.

## Rejected / deferred

### @types/node 26.6.4

Rejected for the current Node 24 runtime/toolchain.

After applying the candidate and installing the exact lockfile, workspace typecheck fails in `thread-stream@4.2.0` because the Node 26 type surface no longer exports `worker_threads.TransferListItem` as expected by that dependency. The candidate was removed and `@types/node` remains pinned to 24.13.4.

This is an evidence-based compatibility hold, not a permanent prohibition. Reconsider alongside a deliberate Node runtime/toolchain upgrade or once the dependent type surface becomes compatible.

### Dependabot production-security group

The raw Dependabot branch requested both `lucide-react 1.52.0` and `pg-boss 12.36.0`. That branch is superseded by the already-reviewed `chore/dependabot-production-security` work that is an ancestor of main. The project deliberately retains the compatible pg-boss release rather than reintroducing the raw grouped update.

## Merge policy

Only the accepted updates above are included in this maintenance branch. Stale Dependabot branch ancestry and lockfile state are not merged wholesale. Runtime/provider/business launch gates remain unaffected by dependency maintenance.
