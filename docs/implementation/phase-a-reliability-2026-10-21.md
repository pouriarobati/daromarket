# Phase A ? Reliability and test foundation

Date: 2026-10-21. Scope: owner-requested Phase A only; no Phase B, production operation or schema change.

## Baseline and execution environment

Audit baseline c504616 was rechecked against clean local/published main 44793cb. The common Git registry is D:/Daromarket/project; integration main is D:/Daromarket/main. Existing historical and detached release worktrees are preserved.

The Windows default Node changed to 24.22.0. Validation uses separately cached Node 24.21.0 and pnpm 12.3.4; no runtime guard was changed. A fresh frozen-lockfile install succeeded in the isolated feature worktree (offline installation lacked tarballs; normal frozen installation completed).

## A1 ? Standard test discovery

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

pnpm audit currently fails: six existing advisories (one high, four moderate, one low) in pinned Vite/sanitize-html. Merge/push/preview promotion is blocked pending resolution, rather than bypassing this gate. A scoped security-update decision was requested; Admin reliability work continues independently.

Formatting exposed two existing Admin tests that matched JSON whitespace instead of contract fields. They now assert parsed schema enum/required values; no API meaning changed. The full unit gate is rerun after this correction.
