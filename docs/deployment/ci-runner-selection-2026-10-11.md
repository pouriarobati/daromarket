# CI Runner Decision — 2026-10-11

## Current state / problem

The private Daromarket GitHub repository's Foundation and Security workflows required the labels `[self-hosted, linux, x64, daromarket]` for **every job**. The latest workflow runs have remained `queued` without a matching online runner. Subsequent pushes cancel preceding runs because of the intentional concurrency policy, but that cancellation is not a green security/quality gate.

## Decision

Default all Foundation/Security jobs to GitHub-hosted `ubuntu-24.04` so they can run without a separately registered Linux runner. Keep the original dedicated-runner choice available: set the repository **Actions variable** `DARO_CI_RUNNER` to exactly `self-hosted` to select `[self-hosted, linux, x64, daromarket]` for every job. When variable is unset or different, the runner is `ubuntu-24.04`.

The runner choice does not weaken the existing CI jobs, GitHub Actions permissions, checkout pinning, read-only checkout credentials, ephemeral local test infrastructure or release gates. Foundation still runs the full database/migration, contract, E2E and production-image validation set. Security still runs audit, Semgrep, Gitleaks, SBOM and conditional CodeQL/dependency review.

## Trade-offs and operating consequences

- GitHub-hosted runners on a **private repository** consume GitHub Actions minutes and may incur costs above the account's included allowance. Monitor the Actions usage/billing setting. The optional self-hosted Linux runner trades machine maintenance for hosted minutes.
- Hosted runners are disposable. Each job must provision its own dependencies and Docker Compose fixtures; do not assume cross-run caches, local secrets, persisted credentials or provider access.
- Provider/live-merchant, customer-data and production tests remain excluded. A green GitHub Actions run cannot close Class-D launch blockers by itself.
- GitHub-hosted availability still depends on organization/repository Actions policies, billing allowance, and GitHub service health. This change fixes the **label requirement**, not every possible source of queueing.
- CodeQL/dependency-review remain conditionally skipped in private repositories without the required GitHub Code Security availability.

## Validation / acceptance

1. Verify the YAML and workflow expressions for each job; confirm that seven runner selectors use the same variable and there are no unsupported `runs-on` values.
2. Push in isolation after diff/format/source checks.
3. Confirm a **new, applicable** Foundation and Security workflow run starts on a GitHub-hosted runner and reaches final `success`; inspect the exact job and step on failure rather than assuming the queue is fixed.
4. Before production release, require the full workflow results and actual independent environment/readiness evidence. Until then the eight launch blockers remain open.
