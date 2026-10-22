# Phase A follow-up: CI, correctness and Admin hardening (2026-10-22)

Scope: local and GitHub changes only. No production system, provider, database or deployment was touched. All eight Class-D launch gates in the [launch blocker registry](../deployment/launch-blockers.json) remain open; nothing below closes any of them.

Published head at the time of writing: `6f0ed73` on `main`, pushed to both `robatec/daromarket` (primary, internal) and `pouriarobati/daromarket` (mirror). Every commit listed was fast-forwarded from its own worktree branch, and each branch and worktree was removed after CI passed.

## CI and repository

- `robatec/daromarket` is now the primary repository; `pouriarobati/daromarket` is kept as a mirror (same `main`). See [CI runner selection](../deployment/ci-runner-selection-2026-10-11.md) for runner defaults and the `DARO_CI_RUNNER` / `DARO_CODE_SECURITY` variables (`059165b`, `6bc32d6`).
- Flaky staff-TOTP enrolment at a 30 s step boundary fixed in the test (`b67af4d`); evidence-packet fixture writes under a disposable root so read-only checkouts pass (`811dcac`).
- Dependabot: CodeQL action updates grouped (`1f0982d`); `pg-boss` excluded pending a schema/telemetry review (`760962c`); `fastify` follows the copy pinned by `@nestjs/platform-fastify` (`605fc03`). Playwright 1.64.1 updated together with its matching browser image digest (`fbe00c6`). All open Dependabot PRs were merged once green or closed as superseded.
- `sanitize-html` 2.18.1 for GHSA-c9rx-x947-fp3h (`be67792`).

## Defects fixed (each with a test that failed before the fix)

| Commit    | Area             | Defect                                                                                                              |
| --------- | ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| `f7d6c8e` | Storefront build | Standalone output lacked `public/`, so the logo request failed in E2E.                                              |
| `43a3a01` | Shipping (Tapin) | One shipment failing the weight check stopped registration of the rest of the batch.                                |
| `e41f089` | Shipping (Tapin) | Data errors detected before any carrier call were recorded as carrier failures.                                     |
| `6b8aba4` | Admin pricing    | Persian digits in scheduled price inputs were not accepted.                                                         |
| `cdc473c` | Admin promotions | Persian digits rejected; validation messages hidden behind a generic error.                                         |
| `98eb716` | Admin SKU        | Persian digits rejected for base price and stock adjustment quantities.                                             |
| `ba2dc38` | Admin a11y       | Reorder (↑/↓) and remove buttons had no item-specific accessible name.                                              |
| `6f0ed73` | Admin UX         | First ↑ / last ↓ on banner lists, collection products and home sections were enabled but did nothing; now disabled. |

## Tests added

- API integration: reservation expiry worker (`4234399`), Tapin fulfillment worker with a fake carrier (`67c125a`).
- Admin browser: stale-response ownership on payment, customer and review pages (`63850b4`); exact requests from pricing, checkout policy, promotions, SKU stock and base price (`4f76967`, `c4b07e8`, `6e3a771`); banner-list reorder ends and submitted order (`6f0ed73`).
- Admin unit: Persian-digit normalisation, accessible names on arrow-only buttons (`dfbf351`), shared reorder helpers (`6f0ed73`).
- E2E: diagnostics for lost-response order recovery in checkout (`2ab8fda`). The intermittent failure recurred once afterwards, in manual probe run [39744044014](https://github.com/robatec/daromarket/actions/runs/39744044014) on `605fc03`: the order POST returned 201 (its response deliberately dropped by the test), `recoveryStatuses` was empty and the page stayed on the checkout review step, so no recovery request was observed. Later push runs passed. Root cause not yet established; the item remains open. Follow-up 2026-10-23: browser-side timeouts and retried recovery added; see [hardening record](checkout-lost-response-recovery-2026-10-23.md).

## Refactors

- Admin dashboards lazy-loaded; entry bundle 449.9 → 423.0 KiB against the 450 KiB budget (`e264a3e`).
- One banner picker for create/edit banner lists (`8684a52`); one `move`/`moveTo` helper (`apps/admin/src/reorder.ts`) and one `ReorderList` component shared by banner lists and both collection forms (`6f0ed73`).

## Validation

- GitHub: Foundation and Security succeeded on `robatec/daromarket` for every published `main` commit above, latest [Foundation](https://github.com/robatec/daromarket/actions/runs/39807164593) and [Security](https://github.com/robatec/daromarket/actions/runs/39807164544) on `6f0ed73` (dependency-review skipped on push by design).
- Local (Windows, pinned Node 24.21.0 / pnpm 12.3.4) at `6f0ed73`: typecheck, lint, format, Admin unit 40/40, Admin browser 25/25, Admin entry bundle 423.1 KiB.
- Limitation: the Admin visual-baseline suite (`pnpm --filter @daromarket/admin test:quality`) is not part of CI and fails on unchanged `main`. Audit mode reports 20 of 20 screenshots unapproved: 6 pixel-level changes (5–9 %), 4 geometry changes and 10 pages without any baseline. The stored baselines date from `7094306` and need human-reviewed regeneration; no visual approval is claimed here.

## Open items

- Standby self-hosted runner for `robatec/daromarket` is **not registered**. `/opt/actions-runner-robatec` exists in the `DaromarketCI` distro with runner 2.338.0 binaries only; its `bin`/`externals` links still point at the mirror runner's directory and must be repointed before `config.sh` will run. Registration and service installation require the owner to run them.
- Five already-integrated cherry-pick branch names need `git branch -D`, which the repository workflow forbids without owner approval.
- Docker cleanup / VHDX compaction of the `DaromarketCI` distro awaits owner approval.
- `pg-boss` upgrade plan, Phase B1 scope and the eight Class-D gates remain owner decisions.
