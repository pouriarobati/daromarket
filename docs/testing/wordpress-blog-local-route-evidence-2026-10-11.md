# WordPress blog local cutover evidence — 2026-10-11

## Production safety
- **Absolutely no production changes**: production WordPress used via public GET only. No write operation or production deployment performed.
- All code changes stay on a non-default branch; do not merge/deploy without a separate staging release review.
- Local development DB and local S3 are 127.0.0.1 endpoints.

## Verification results
- Snapshot: 358 published posts, 358 SEO records, 9 categories, 127 tags, 5 authors, 586 taxonomy edges, 3681 archived media records (including 3 recovered original assets).
- Local database reconciliation: 358/358 article payloads and SEO matched exactly, 3681/3681 asset records.
- Production read-only delta audit: 358/358; no added/deleted/modified post or slug at audit time.
- On independent local renderer (3203) + local API (3102): 716/716 HTTP checks passed across all 358 articles (200 and canonical/title/JSON-LD/noindex) and 358 legacy URLs (308 to /blog/).
- Regression fixed: double-encoding of Persian route params and missing Persian numeral normalization in API slug lookup (WordPress article 15791).
- On standard local ports 3000/3100 after restart, 12/12 sampled checks passed. Full repeat against the proxy exceeded shared development network rate limit of 3000 requests/15 minutes; no rate-limit security policy was disabled.

## Remaining release gates
- Staging environment with verified isolation and no production provider credentials must be provisioned/configured before its browser, media HTTP and redirect smoke tests can run.
- Do not merge this branch into a deployment-triggering branch until staging evidence and rollback plan are approved.
- Imported rich HTML ArticleWrite is now explicitly rejected by the backend with `InvalidStateTransition` / `LegacyHtmlEditorRequired`. A rich HTML-aware editor is still required before staff can edit these articles; publication status operations remain separate.
- The six originally absent WordPress og:image values use fallback media; no fabricated source SEO metadata.

## Additional read-only verification (2026-10-11)
- Confirmed the backend edit lock with `node --env-file=.local/api.env apps/api/scripts/verify-wordpress-rich-html-write-guard.mjs`: a real imported article rejects legacy block-editor updates as `InvalidStateTransition / LegacyHtmlEditorRequired`; its version and source SHA-256 remain unchanged; the database transaction is rolled back explicitly.
- Enumerated 3,681 WordPress media records from the **loopback development database**; local S3 `HeadObject` completed for all **7,362** source/derivative objects. **Zero missing objects and zero byte-length mismatches**. This is a storage-presence and length check, not a claim of full byte-level S3 SHA verification.
- Existing staging smoke harness passed for local-only Storefront `http://localhost:3000`, API `http://127.0.0.1:3100`, Admin `http://127.0.0.1:4173` (health, security headers, noindex, robots, sitemap). This was **not** an externally deployed staging test.
- All repository CI jobs for the PR were still queued on the self-hosted runner at the time of review; CI success must be confirmed before making the PR ready to merge.
- Both scripts fail closed unless `DARO_ENV=development` and database / S3 endpoints resolve to loopback hosts. They make no writes to WordPress production or any production service.

## Inline image HTTP follow-up
- An HTTP image smoke check across 25 distributed articles found one malformed media URL in WordPress article 5892: a foreign host prefix remained ahead of a local asset marker. This was caused by path-only URL replacements running before complete absolute URL replacements for another source host sharing the same path.
- `remapHtml` now resolves **all absolute URL aliases before any pathname-only fallback**; a unit regression exercises two media source hosts with an identical upload pathname.
- Before repairing, all 358 rendered HTML records were backed up under the ignored local migration snapshot directory. The existing guarded `--repair-existing-html` importer ran only against the loopback development database, finding **1** record requiring repair, **0** new article inserts, and **358** preserved records.
- Post-repair: 25 sampled articles returned 200; 54 inline image tags; 78 unique local HTTP media URLs returned image content successfully; **0** HTTP failures.
- Independent snapshot-to-database audit still reports **358/358 original HTML, SEO and WordPress payload exact matches**, and **3681/3681 media records**, with zero failures. A verifier regression now rejects foreign prefixes on internal media markers.
- **No production WordPress data, live media, DNS, routing, infrastructure or deployment was modified.** This is local rendered-HTML repair only.

## Final full-image sweep and safe main reconciliation (2026-10-11)

- The PR branch was reconciled with the latest `origin/main` by a non-fast-forward merge **inside the feature branch only**. `main` and all production environments remain untouched. `git merge-tree` reported no conflicts; TypeScript typechecks passed after rebuilding generated API contracts and client declarations.
- API unit tests: **128/128 PASS**. Storefront unit tests: **124/124 PASS**. WordPress importer HTML/safety regression tests: **7/7 PASS**.
- Extended read-only audit of all **358** local published article HTML records found **771** inline image tags. Before correction, **21** had partial filename-prefix substitution (e.g. a leftover `.2.jpg` suffix). The remapper now sorts absolute URL variants and pathname-only aliases by descending length, keeping absolute variants first.
- Backed up all 358 local rendered HTML records to the ignored local migration snapshot directory before any repair. Re-ran the explicitly local-only `--repair-existing-html` importer: **5 articles changed, 0 inserts, 358 existing preserved**. This only updated the separate sanitized display HTML field in local PostgreSQL.
- **771/771** inline image tags now have well-formed internal media URLs. An independent DB cross-reference verified that all 771 image references point to **ready** derivative records (**769 unique**), with **zero missing or invalid links**. Original WordPress raw HTML, source payload, metadata and SEO still match the archive for **358/358** posts.
- Updated migration guard refuses any non-development environment or non-loopback PostgreSQL **or S3 endpoint**, including mixed configurations with local DB and remote object storage. The guard is tested; no production writes were attempted.

### Remaining deployment restrictions

- The PR **must stay Draft** until self-hosted GitHub Actions Foundation and Security checks finish successfully and a truly isolated Staging environment is available. Those workflow jobs were queued, not successful, when last checked.
- A local staging-style smoke test is **not evidence of a real external staging deployment**. No external Staging was provisioned or modified.
- Do **not** merge to a branch with automatic production deployment, and do **not** change the WordPress production source, media, DNS, providers, gateways or database.

## GitHub Actions follow-up — 2026-10-12
- The self-hosted `daromarket-wsl-ci` runner did accept the Foundation job in [run 38174495120](https://github.com/pouriarobati/daromarket/actions/runs/38174495120). Checkout, Node setup and pnpm installation began; the run was then canceled while pnpm dependencies were downloading. The initiator of the cancellation is not known.
- The `if: always()` cleanup attempted `pnpm infra:down` even though `.local/compose.env` had never been created. That caused a separate, misleading Docker Compose error, and pnpm retried downloading already canceled dependencies.
- The Foundation workflow now checks for `.local/compose.env` before cleanup and uses the equivalent scoped Docker Compose down command directly, removing CI volumes only if the fixture exists. This prevents a canceled early-install run from spuriously failing in teardown.
- At this audit, GitHub returned runner `daromarket-wsl-ci` as `online / busy`, even with zero in-progress workflows and no local Runner.Worker. The broker temporarily reported a conflicting session on WSL restart; the service subsequently reconnected. GitHub Runner registration and authorization require separate, approved account-level operations; do not remove/re-register it without validated access.
- The Foundation and Security workflows are **not green**. Keep this PR Draft and **never deploy or modify production**.

## Security scan recovery — 2026-10-12
- The previously queued Security run `38174495127` executed on the existing self-hosted runner. `sast`, `dependency-audit`, and `sbom` succeeded; `secret-scan` failed on **three historical generic-api-key heuristic findings**.
- Confirmed both reported WordPress importer lines refer to the `DARO_S3_SECRET_KEY` **environment variable**, not an embedded secret. The third is explanatory WooCommerce migration prose. Narrow historical allowlists were added to `.gitleaks.toml`, constrained by the exact original commit SHA, path and `generic-api-key` rule. New leaks elsewhere or in future commits remain detectable.
- A fresh Security run, rather than those old results, is required to establish a green gate. Do not bypass or disable Gitleaks.
- The Foundation run `38174495120` executed on the WSL runner but was canceled during `pnpm install`; its always-running teardown tried to call `pnpm infra:down` before `.local/compose.env` existed, causing an unrelated cleanup error. The revised teardown safely skips missing fixtures and uses scoped Docker Compose without pnpm. Both branches were tested in Linux with a fake Docker executable, never touching real containers.
- This record documents **no production modifications**; both CI checks must pass before any release decision.

## Completed security and Foundation lint correction — 2026-10-12
- Security run [38176017540](https://github.com/pouriarobati/daromarket/actions/runs/38176017540) completed successfully: **SAST, secret-scan, dependency-audit and SBOM all passed**. CodeQL/dependency-review were conditionally skipped per private-repository feature availability.
- Foundation run [38176017510](https://github.com/pouriarobati/daromarket/actions/runs/38176017510) successfully completed checkout, dependency installation, `env:init`, CI infrastructure start, DB prepare and DB migrations. Its teardown also succeeded.
- Foundation then failed at ESLint: four `@typescript-eslint/no-floating-promises` violations in the newly added WordPress API and Storefront slug unit tests (two `test(...)` calls each). The tests now use `await test(...)`; the full local `pnpm lint` completed with exit code 0.
- The next Foundation workflow must run on the corrected commit and pass **all** lint, typecheck, unit/integration, build, formatting, audit and production-image checks before the PR is ready.

## Foundation formatting gate — 2026-10-12
- Foundation run [38176525815](https://github.com/pouriarobati/daromarket/actions/runs/38176525815) passed dependency install, infrastructure setup, database migrations, **full lint/typecheck/unit/integration tests**, and the **full production application build**.
- The next gate, `pnpm format:check`, identified eight previously unformatted migration-related files (seven `apps/api/scripts/*.mjs` files plus `apps/storefront/test/blog-slug-params.test.ts`). This was a **formatting failure**, not a runtime test failure.
- Ran pinned Prettier against exactly those eight files without behavior changes. The full repository `pnpm format:check` now passes (exit 0), as do all seven importer regression tests and both Storefront Persian blog slug tests.
- The corrected Commit still requires green Foundation and Security workflows; no `main` merge or production change.
