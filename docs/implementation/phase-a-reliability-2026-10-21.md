# Phase A - Reliability and test foundation

Date: 2026-10-21. Scope: owner-requested Phase A only; no Phase B, production operation or schema change.

## Baseline and execution environment

Audit baseline c504616 was rechecked against clean local/published main 44793cb. The common Git registry is D:/Daromarket/project; integration main is D:/Daromarket/main. Existing historical and detached release worktrees are preserved.

The Windows default Node changed to 24.22.0. Validation uses separately cached Node 24.21.0 and pnpm 12.3.4; no runtime guard was changed. A fresh frozen-lockfile install succeeded in the isolated feature worktree (offline installation lacked tarballs; normal frozen installation completed).

## A1 - Standard test discovery

Branch: fix/phase-a-test-foundation-20261021.

Confirmed: the old API runner selected only dist/test/unit/*.test.js, omitting colocated Zibal/Digipay tests. The root runner also selected only four foundation script files, leaving migration, importer and additional infrastructure regression tests outside pnpm test.

The source-driven registry now recursively classifies test files under apps, packages and scripts, rejects unknown test/spec placements, rejects empty required suites, and verifies every selected compiled artifact exists before invoking Node. Generated output and dependency directories are excluded, so stale compiled tests cannot create false coverage. API colocated tests run with unit tests; database integration tests remain in the serial integration command. Tooling's two existing imported test files retain their original owner. Migration/importer script tests use offline fixtures and injected transports. No production migration command is invoked.

Local and CI use the same registry: pnpm test:discovery audits ownership, pnpm test runs all non-database Node suites, and pnpm test:integration executes the database suite and migration validator. CI runs discovery immediately after installation. Browser E2E remains the existing separate gate.

### EPERM root cause and reproduction

With the same built api-client file and the exact Node 24.21.0 executable:

```powershell
node --test packages/api-client/dist/test/client.test.js
```

Inside the restricted agent sandbox: exit 1, spawn EPERM in node:internal/test_runner/runner before test execution. Outside that sandbox with authorized child-process execution: exit 0, 2/2 tests pass. The same A/B observation also occurred with the default Node 24.22.0 (diagnostic only, not accepted project validation).

Evidence identifies the sandbox process-launch boundary, not a failing test assertion or an inherent Windows test-runner defect. The underlying OS/agent enforcement rule is not visible from this session. Run validation in an authorized process-capable terminal/CI with the pinned runtime. Test isolation, exit handling and version guards remain enabled; no retry masking or isolation-disabling workaround was added.

### Validation

- pnpm install --frozen-lockfile: exit 0.
- pnpm test: exit 0; tooling 8, client 2, API 149, Storefront 148, Admin 31, script tests 102 passed; one existing Linux shell teardown test explicitly skips Windows. Total 440 passed, one skipped.
- pnpm typecheck: exit 0 across all workspaces.
- pnpm lint: exit 0, including architecture/import/environment checks.
- pnpm build: exit 0 for all workspaces and all three applications.
- pnpm test:integration: exit 0; 34 tests passed and isolated clean/upgrade/replay/application-boot migration validation passed. Only the configured local test database was used; provider switches were disabled in the worktree-local configuration copy.
- New registry regression tests cover payment ownership, integration separation, nested discovery, orphan rejection, empty-suite rejection, missing compilation output and assertion-failure exit propagation.

Release receipt and subsequent Admin work will be recorded after their actual verification. This is not a production-readiness claim.

Additional gates: pnpm test:e2e passed on pinned Chromium 153.0.8010.12; pnpm accessibility:check passed its existing 14-viewport scope. pnpm format:check initially failed on two baseline files (openapi.json and e2e.mjs); formatting-only corrections preserve parsed OpenAPI JSON equality and contracts:check passes. Final format gate passes.

Historical initial gate (resolved by the approved patch below): pnpm audit failed: six existing advisories (one high, four moderate, one low) in pinned Vite/sanitize-html. Merge/push/preview promotion was held pending resolution. The owner subsequently approved the scoped security update; no audit gate was bypassed.

Formatting exposed two existing Admin tests that matched JSON whitespace instead of contract fields. They now assert parsed schema enum/required values; no API meaning changed. The full unit gate is rerun after this correction.

## A2 - Admin request ownership

Branch: fix/phase-a-admin-races-20261021 (stacked on A1 until release gates close).

Browser reproduction against the real CommerceApp with injected API promises confirmed both Order failures: late A replaced displayed B, and three old mutation forms remained usable while B loaded. Product cross-record scenarios already passed because ProductEditor has key={id}; that existing protection was preserved, not reimplemented.

The authenticated page Suspense boundary now keys by pathname, synchronously replacing old page data/loading/errors/forms on navigation. This also isolates the inspected Payment, Customer and Review detail pages that share component instances across IDs. Session state stays outside this boundary. Order reads additionally use a latest-request identity guard, invalidated on unmount, for same-page overlapping reads and stale errors. Order and shipment responses publish together. No mutation is retried or cancelled, no API or transaction contract changes, and no CSS change.

Evidence: four browser scenarios (Order/Product late success, hidden old forms and late failure) now pass; the two Order scenarios failed before the fix. Admin unit tests pass 33/33, including out-of-order success, stale failure, unmount invalidation and current-error propagation. Admin typecheck, full lint/architecture and Admin build pass; entry budget reports 450.0 KiB within the 450 KiB threshold. Browser harness is loopback-only with external/API network requests blocked, and uses synthetic fixtures rather than a live API. pnpm test:admin:browser is included in pnpm check, including the existing CI browser container. Other inspected detail pages receive the shared identity boundary; exhaustive browser coverage of every Admin page is not claimed.

## A3 - Recoverable Admin session bootstrap

Branch: fix/phase-a-admin-session-20261021.

The browser harness reproduced both session-read and CSRF bootstrap failures against the pre-change CommerceApp: neither offered usable recovery. Bootstrap now distinguishes loading, authenticated, unauthenticated (session endpoint 401 only), and recoverable error. Failed bootstrap exposes a localized explicit retry; it does not loop or replay mutations. Effect cleanup ignores completion after unmount. Password/TOTP login and logout remain supported. Login was extracted into a lazy AdminLogin component to preserve the existing Admin entry budget.

Validation: Admin unit tests pass 35/35; browser harness passes all eight scenarios (nine Node test results including the parent), covering both bootstrap failures/retry, password and TOTP login/logout, and all four record-race regressions. Corrected pre-fix reproduction is recorded in session-before-corrected.log; session-after.log records the passing implementation. Admin build passes the unchanged 450 KiB entry budget at 449.9 KiB. These are synthetic loopback browser tests; live authentication providers are not contacted.

## Combined Phase A validation and release handoff

On 2026-10-21, the complete `pnpm check` exited 0 on Windows with Node 24.21.0 and pnpm 12.3.4 after combining A1/A2/A3 and the [approved security fixes](phase-a-security-patches-2026-10-21.md). Validation log: ignored `test-results/phase-a/combined-check.log` (archived under main before task-worktree cleanup).

| Command / gate                                                 | Observed result                                                                                                                               |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                               | Exit 0; shared content store, independent worktree installation                                                                               |
| `pnpm check`                                                   | Exit 0, complete sequence below                                                                                                               |
| `pnpm contracts:check`                                         | Generated contracts match source                                                                                                              |
| `pnpm lint`                                                    | Includes workspace/import/environment architecture checks; passed                                                                             |
| `pnpm typecheck`                                               | All workspaces passed                                                                                                                         |
| `pnpm test`                                                    | 446 passed, one existing Linux-only shell test skipped on Windows: tooling 8, client 2, API 149, Storefront 148, Admin 35, scripts 104 passed |
| `pnpm test:integration`                                        | 34 passed; clean/partial upgrade/replay/application-boot migration validation passed in isolated test namespace                               |
| `pnpm build`                                                   | All applications and shared packages passed                                                                                                   |
| `pnpm test:e2e`                                                | Existing Admin/catalog/media/price/inventory/SSR journey passed with pinned Chromium                                                          |
| `pnpm test:admin:browser`                                      | Eight scenarios passed, nine Node test results including parent                                                                               |
| `pnpm accessibility:check`                                     | Existing 14-viewport checks passed; Chromium 153.0.8010.12; minimum resting text contrast 4.87:1                                              |
| `pnpm format:check`                                            | Passed                                                                                                                                        |
| `pnpm audit`                                                   | No known vulnerabilities found at validation time                                                                                             |
| `pnpm test:discovery`                                          | 154 source test files classified across eight owners; no orphan                                                                               |
| `node scripts/foundation/check-admin-entry-budget.mjs`         | 449.9 KiB, below unchanged 450 KiB limit                                                                                                      |
| `python scripts/validate-repository.py` and `git diff --check` | Repository/link/workspace/diff integrity passed                                                                                               |

### Changes and commit trace

- `fix/phase-a-test-foundation-20261021`: 42f6727, 052bd8a. Discovery/runner/CI and discovery regression tests; parsed-schema assertions in two existing Admin tests. OpenAPI JSON and e2e.mjs formatting only.
- `fix/phase-a-admin-races-20261021`: 5446ee6. CommerceApp pathname boundary, OrdersAdmin latest-request helper, unit/browser regressions and browser fixture/runner.
- `fix/phase-a-admin-session-20261021`: a8c5703. Explicit session state/retry, extracted lazy AdminLogin, unit/browser recovery and password/TOTP/logout tests.
- `fix/phase-a-security-patches-20261021`: 3213556 and e75c44a. Exact Vite/sanitize-html patch pins and lockfile; candidate-owned preview dependency installation, direct-pin checks and two regression tests. Security branch was safely rebased onto A3 without rewriting published history.

All changes are stacked above the unchanged published baseline 44793cb. Integration uses fast-forward into local main and publication from that main only; the final task receipt and ignored preview state record the actual resulting publication/runtime commit. Preflight builds and checks the candidate while the old healthy preview stays online. Production, business rules, API semantics and database schema are unchanged. Phase B is not started.

### Remaining limits and risks

This validates Windows and pinned Chromium, not a fresh Linux CI result, manual screen-reader/device review or owner visual approval. The Linux-only skip remains explicit. Browser race coverage targets Order/Product; the inspected Payment/Customer/Review pages share the pathname reset but do not each have new end-to-end scenarios. Navigation intentionally discards the prior page's unsaved form state. Mutation responses are never replayed or cancelled. The Admin entry bundle is close to its existing limit. The sandbox EPERM boundary is reproduced and documented; its underlying enforcement rule is outside repository control. Preview installation requires registry/store availability and fails before live cutover if unavailable. Production launch gates and real provider acceptance remain unchanged.
