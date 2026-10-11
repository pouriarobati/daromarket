# Divergent branch reconciliation — 2026-10-11

## Scope and safety decision

A repository audit found 285 local branches, 106 worktrees, 9 remote branch tips not ancestors of `origin/main`, and 8 worktrees with uncommitted tracked changes. GitHub reported **zero open pull requests** at the time of the audit.

The nine divergent remote branches below are **older competing implementations** of functionality already present on `main`. They must **not** be merged using their old file contents: doing so would introduce competing migrations, divergent API/checkout contracts, or stale generated OpenAPI artifacts. They are resolved using an explicit **`ours` ancestry merge**. This retains their commit history and marks them as superseded **without changing the currently deployed code or claiming to ship their individual patches**.

| Superseded remote branch | Canonical implementation currently on `main` | Reason not to replay source patch |
| --- | --- | --- |
| `feat/admin-routes-shipping-services-1008` | Admin shipping and shipments screens, shipping service configuration, Tapin adapters | Older shipping/schema snapshot |
| `feat/tapin-shipping-integration` | Tapin client, fulfillment, geographic sync, checkout snapshots, weight handling | Earlier code, including a replaced parcel-weight implementation |
| `feat/tapin-tipax-runtime-1008` | `0061_tapin_tipax_service`, `0063_tipax_geography`, Tipax integration and coverage | Branch adds obsolete `0060_tapin_tipax_runtime` migration |
| `feat/zibal-payment-integration-1010` | Canonical Zibal payment routes/provider, local simulator and tests | Alternative HTTP interfaces and an obsolete `0068_zibal_request_state` migration colliding with NikSMS `0068` |
| `feat/zibal-provider-1010` | Canonical Zibal request/verify, checkout and payment-domain integration | Competing earlier provider and route layout |
| `fix/zibal-test-lint-1010` | Current payment tests and lint fixes | Prior-version test files |
| `feat/niksms-addressbook-sync-1010` | NikSMS queue, transport, directory and tests; migrations `0068` and `0070` | Main contains the reconciled implementation |
| `feat/niksms-local-safety-1010` | Guarded NikSMS local sync and `niksms-local-smoke.mjs` | Implemented on main by `08f6f49` |
| `fix/ci-format-sms-1009` | Current migrations and generated contract artifacts | Obsolete formatting changes would replace newer OpenAPI contracts |

**Important:** a resolved Git branch is not evidence of end-to-end business readiness. External provider credentials, production shipment evidence, remaining catalog weight verification, live payment/OTP cutover, and migration reconciliation retain their separate launch gates.

## Independently unfinished and protected work

The following worktrees had uncommitted tracked changes and were **left untouched** by the branch-history closure:

- `daromarket` — production homepage import/template/taxonomy work in progress.
- `.worktrees/wordpress-blog-1011` — WordPress article/media/SEO import work in progress.
- `daromarket-worktrees/footer-enamad-treatment` — unfinished Tapin/Tipax cleanup against a historical branch.
- `daromarket-worktrees/integration-remaining-1008` — merchandising and generated contracts reconciliation.
- `daromarket-worktrees/launch-blocker-registry` — launch requirements and preflight edits.
- `daromarket-worktrees/payment-local-sim-1010` — payment simulation/release guard edits.
- `daromarket-worktrees/product-presentation-enrichment` — older enrichment scripts and migration.
- `daromarket-worktrees/tapin-checkout-1009` — earlier Tapin tests and checkout patch; current main already implements separate package tare logic.

The following **five additional local-only committed branch tips** are also superseded by newer canonical `main` implementations and are reconciled by history-only merges:

- `integration/remaining-unmerged-1008` — readings CMS and storefront blog, self-hosted CI, and IRANSansXV assets are already integrated via current migrations, workflow, and font assets. Its *uncommitted* merchandising/contract edits remain unreviewed and protected.
- `assistant/remaining-sweep-1007` — the current manifest already carries Vite `8.3.2`, `typescript-eslint` `8.71.1`, and Prettier `3.9.9`; older dependency-maintenance commits are superseded.
- `feat/payment-local-simulation-and-zibal-1010` — the canonical `local-payment-simulator.ts` and Zibal integration supersede alternative simulator routes and modules. Its *uncommitted* payment/release-guard edits remain unreviewed and protected.
- `feat/tapin-tipax-runtime-1008` — local commit `e91182e` adds a pre-canonical Tipax runtime and obsolete `0060` migration. Its *uncommitted* shipping changes remain protected.
- `fix/zibal-test-lint-1010` — local commit `8776e98` only changes obsolete Zibal test formatting; main uses the canonical Zibal tests.

No worktree, uncommitted change, or provider configuration was deleted. **The outstanding dirty files are not implied to be integrated by these ancestry merges.**

## Completion of the two October 11 content worktrees

- `feat/homepage-legacy-parity-20261011` commit `043f121` was reviewed and cherry-picked as `c3ef255` on main; the operational homepage content was locally imported with documented evidence. The old branch is retained only for provenance.
- `feat/wordpress-blog-preservation` commit `e362f15` was reviewed and cherry-picked as `f4b9e6c` on main, then the migration conflict was fixed by moving the blog archive to `0073_wordpress_blog_legacy.js` behind Tipax's `0072` migration. The original branch is retained only for provenance; the canonical `main` code supersedes its older `0072` filename.

Both old local tips are included in a *history-only* `ours` merge so that `git branch --no-merged` does not misleadingly report unfinished code. This does not rewrite or delete either original worktree. Production deployment evidence is tracked separately.

## Validation and controls

1. The `ours` merge must leave the application tree unchanged (except this reconciliation record).
2. `git branch -r --no-merged origin/main` should return no branch once the reconciliation is pushed and fetched.
3. No duplicate migrations, outdated OpenAPI artifacts or obsolete payment endpoints may be reintroduced.
4. Any remaining code changes must be merged as separately tested, scoped feature patches; do not auto-commit a dirty worktree from a different thread.
