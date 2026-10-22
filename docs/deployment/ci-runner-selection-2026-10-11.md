# CI Runner Decision — 2026-10-11

## Current state / problem

The private Daromarket GitHub repository's Foundation and Security workflows required the labels `[self-hosted, linux, x64, daromarket]` for **every job**. The latest workflow runs have remained `queued` without a matching online runner. Subsequent pushes cancel preceding runs because of the intentional concurrency policy, but that cancellation is not a green security/quality gate.

## Decision

**2026-10-12 correction:** Default this _private_ repository's Foundation/Security jobs to the already-registered Linux self-hosted runner `[self-hosted, linux, x64, daromarket]`. The `DaromarketCI` WSL 2 distro contains the `daromarket-wsl-ci` runner (systemd service `actions.runner.pouriarobati-daromarket.daromarket-wsl-ci`) and its Docker engine. Earlier `ubuntu-24.04` jobs failed before runner allocation (0 steps, empty runner name, ~3 seconds), including jobs on `main`; the exact hosted-allocation cause is not proven and may involve account Actions policy or billing. When the repository **Actions variable** `DARO_CI_RUNNER=hosted` is set explicitly, jobs use `ubuntu-24.04` instead. A public repository still defaults to hosted unless the variable is explicitly `self-hosted`. This selector change is isolated to the blog PR until a guarded main merge is separately authorized.

**2026-10-22 update:** The repository is now also published as `robatec/daromarket` (Enterprise organization with GitHub-hosted runners and Code Security). Jobs in a `robatec`-owned repository default to `ubuntu-24.04` unless `DARO_CI_RUNNER=self-hosted` is set explicitly, because Dependabot-triggered runs cannot read repository variables and otherwise queue indefinitely for a self-hosted runner. The CodeQL/dependency-review gate previously read `vars.GITHUB_CODE_SECURITY`, which GitHub cannot store (variable names must not start with `GITHUB_`), so those jobs only ran for public repositories; the gate now reads `vars.DARO_CODE_SECURITY == 'enabled'` or a `robatec`-owned repository. `pouriarobati/daromarket` keeps its previous selection behavior.

**2026-10-22 state:** `robatec/daromarket` has `DARO_CI_RUNNER=hosted`; `pouriarobati/daromarket` has `DARO_CI_RUNNER=self-hosted` and is the only repository with a registered runner (`daromarket-wsl-ci`). If hosted billing stops, robatec jobs cannot fall back until a second runner is registered for it and its variable is set to `self-hosted`. A standby directory `/opt/actions-runner-robatec` exists but is not registered; see the [follow-up record](../implementation/phase-a-followup-2026-10-22.md#open-items).

The runner choice does not weaken the existing CI jobs, GitHub Actions permissions, checkout pinning, read-only checkout credentials, ephemeral local test infrastructure or release gates. Foundation still runs the full database/migration, contract, E2E and production-image validation set. Security still runs audit, Semgrep, Gitleaks, SBOM and conditional CodeQL/dependency review.

## Trade-offs and operating consequences

- GitHub-hosted runners on a **private repository** consume GitHub Actions minutes and may incur costs above the account's included allowance. Self-hosted runners avoid hosted-runner minute charges but require the local Windows/WSL host to stay powered on, patched, and available. Explicit hosted opt-in requires checking the repository Actions policies and billing first.
- Hosted runners are disposable. Each job must provision its own dependencies and Docker Compose fixtures; do not assume cross-run caches, local secrets, persisted credentials or provider access.
- Provider/live-merchant, customer-data and production tests remain excluded. A green GitHub Actions run cannot close Class-D launch blockers by itself.
- GitHub-hosted availability still depends on organization/repository Actions policies, billing allowance, and GitHub service health. This change fixes the **label requirement**, not every possible source of queueing.
- CodeQL/dependency-review remain conditionally skipped in private repositories without the required GitHub Code Security availability.

## Validation / acceptance

1. Verify the YAML and workflow expressions for each job; confirm that seven runner selectors use the same variable and there are no unsupported `runs-on` values.
2. Push in isolation after diff/format/source checks.
3. Confirm a **new, applicable** Foundation and Security workflow run is allocated to the self-hosted `daromarket-wsl-ci` runner and reaches final `success`; inspect the exact failed step if any. On Windows startup, initialize `DaromarketCI` so its systemd runner starts. Do not treat completed-but-failed jobs as success.
4. Before production release, require the full workflow results and actual independent environment/readiness evidence. Until then the eight launch blockers remain open.
