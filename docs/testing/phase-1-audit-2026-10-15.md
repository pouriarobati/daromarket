# Phase 1 — Baseline and critical-flow audit (2026-10-15)

**Updated status: static checks, database Integration and Commerce E2E PASS after Docker recovery; Admin visual regression baseline requires review.**

**Repository:** `pouriarobati/daromarket` at `main` / `40a0877` (clean at audit start).
**Scope:** production build, contracts, TypeScript, lint, unit/component tests, accessibility baseline, Admin SPA route responses, local Docker/PostgreSQL readiness, and Cart/Checkout/Order E2E entry. No WordPress production writes, real PSP/SMS requests, deployments, migrations or alterations to live data.

## Verified results

| Verification                                   | Result                 | Notes                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm contracts:check`                         | PASS                   | Generated API contracts match source.                                                                                                                                                                                                                                                          |
| `pnpm lint`                                    | PASS                   | Repository-wide lint/boundary validation.                                                                                                                                                                                                                                                      |
| `pnpm typecheck`                               | PASS                   | All workspaces.                                                                                                                                                                                                                                                                                |
| `pnpm test`                                    | PASS                   | API unit 129/129, Storefront 125/125, Admin 19/19; other workspace/foundation tests also run; one optional test was skipped.                                                                                                                                                                   |
| `pnpm build`                                   | PASS                   | Includes Next.js production build and Admin Vite build.                                                                                                                                                                                                                                        |
| `pnpm format:check`                            | PASS                   | Repository formatting gate.                                                                                                                                                                                                                                                                    |
| `pnpm security:preflight`                      | PASS                   | Static hardening preflight, not a pen test.                                                                                                                                                                                                                                                    |
| `pnpm observability:preflight`                 | PASS                   | Static observability policy validation.                                                                                                                                                                                                                                                        |
| `pnpm audit --audit-level=moderate`            | PASS                   | No known vulnerabilities reported at audit time.                                                                                                                                                                                                                                               |
| `pnpm accessibility:check -- --channel=chrome` | PASS                   | Chrome 154; foundation UI across 14 viewports; minimum measured resting text contrast 4.87:1. Does not certify every business screen.                                                                                                                                                          |
| Admin served SPA route smoke                   | PASS                   | HTTP 200 and `X-Robots-Tag: noindex` for `/`, `/operations/data-quality`, `/operations/jobs`, `/access`, `/shipments`, `/orders`, `/catalog/products`, `/merchandising/home-template`, `/shipping`, and `/content/articles`. Only confirms routing/SPA entry, not authenticated page behavior. |
| `pnpm launch:preflight`                        | PASS static invariants | Still reports **all eight Class-D launch gates unresolved**; **NOT** launch authorization.                                                                                                                                                                                                     |

Local machine used Node.js 24.21.0 and pnpm 12.3.4. Test/browser evidence is local and must not be labeled as Staging/Production acceptance.

## Initial blocked runtime verification (before Docker recovery)

- Docker Desktop is installed but its Engine is not running. Windows service `com.docker.service` is **Stopped**; attempted `Start-Service` failed due to insufficient permission.
- Neither local PostgreSQL port `127.0.0.1:57542` nor test PostgreSQL `127.0.0.1:57543` was listening.
- Attempted `pnpm test:e2e -- --channel=chrome` returned **`ECONNREFUSED 127.0.0.1:57543`** during test fixture `provisionReferences`, before any Cart/Checkout/Payment browser scenario. This is an infrastructure failure, **not** a passing or failing purchase-flow assertion.
- `pnpm test:integration` and authenticated `pnpm --filter @daromarket/admin test:quality` have **not** been executed in this audit due to the unavailable isolated test database. The Admin HTTP route smoke cannot replace them.
- No database ledger/migration state or real API readiness could be confirmed at runtime.

## Initial completion queue — Phase 1 (updated by the retest below)

1. **P0 / Environment:** Start Docker Desktop Engine through authorized Windows service access; verify the daemon, then `pnpm infra:status`. Bring up existing local-only Docker Compose infrastructure using `pnpm infra:up`; **do not** reinitialize or remove existing volumes/secrets. Confirm that the runtime and test PostgreSQL volumes are the intended ones and take a verified backup before any schema mutation.
2. **P0 / Database:** Read `pnpm db:status`, reconcile forward-only migration ledger with code and review backups before applying any pending local migrations. Prove test DB readiness and isolation from production or WordPress.
3. **P0 / API:** Run `pnpm test:integration` (including repeat/fresh/partial migration checks) and fix any reproducible failures; retain test logs.
4. **P0 / Commerce browser:** Run `pnpm test:e2e -- --channel=chrome` and verify both 320–430 px mobile and desktop critical journeys: Home/Search/Category → PDP/QPDP → Cart quantity → address → Shipping → Checkout → Order; add separate payment-success/failure/cancellation, stale quote, unavailable SKU, retry/idempotency and tracking cases where provider/test fixture supports them.
5. **P0 / Admin browser:** Run `pnpm --filter @daromarket/admin test:quality` with the isolated local test DB; exercise authenticated Operations, Shipments, Shipping, Catalog, Orders, RBAC and negative cases.
6. **P0 / Release discipline:** Triage actual test failures as code bug vs missing external provider evidence; open bounded fix tasks with reproduction, domain owner, acceptance, regression coverage and rollback. Re-run gates after each fix.
7. **P1 / Real-device UX acceptance:** Review PLP filters/sort, QPDP overlay, mobile bottom nav, Header search, Product Card and empty/error/loading states on actual phones and desktop. Existing CSS fixture/Chrome checks are not a substitute for real devices.

**Exit criteria:** `build`/`lint`/`typecheck`/`test` green; clean migration ledger; API integration, critical Commerce E2E and authenticated Admin quality tests green; no unresolved P0 regression. The eight external Class-D blockers remain separate launch gates.

## Evidence and traceability

Local machine audit logs (git-ignored): `.local/audits/phase1-2026-10-15/`. Browser screenshots: `test-results/phase-06b/`. Source of truth for launch: `docs/deployment/launch-blockers.json`, `docs/deployment/production-launch-closure-2026-10-10.md`, and `docs/product/founder-council-final-backlog-2026-10-11.md`.

**Initial finding before Docker recovery:** Independent static tests passed; runtime purchase-path acceptance was not yet available. See the subsequent Docker recovery results below.

## Docker recovery and runtime retest — 2026-10-15 (13:51+03:30 onward)

**State:** Docker Linux Engine recovered; primary runtime checks PASS; Admin visual golden baseline still requires review.

- Docker Desktop Linux Engine **29.8.2** responded successfully (Windows `com.docker.service` remains stopped but the Docker Linux Engine is available).
- `pnpm infra:up` brought the existing local `postgres`, `postgres-test` and Garage S3 containers online. Both PostgreSQL 18.6 containers reported **healthy** and the S3 local listener was reachable. Existing volumes and credentials were preserved; no `down --volumes`, `env:init` or reset was performed.
- `pnpm db:status`: **PASS** for both Development and Test PostgreSQL 18 / `pg_trgm` / pg-boss schemas.
- `pnpm test:integration`: **33/33 PASS**, including core API/Checkout/Inventory/OTP/S3/Search checks. The migration validator also **PASS** for clean installation, partial-to-latest upgrade, replay no-op, protected Admin and Boot in an isolated test namespace.
- `pnpm test:e2e -- --channel=chrome`: **PASS** with Chrome 154. Covered authenticated Admin→Catalog/Media/Pricing/Inventory/SEO→publication, SSR PLP/PDP, responsive/availability edge cases and customer Cart/Checkout/Order creation plus Admin cancellation according to the existing E2E script. Does not assert real production PSP settlement or actual provider delivery.
- `pnpm --filter @daromarket/admin test:quality`: **FAIL** on screenshot comparison `dashboard-desktop.png`. The October 3 committed visual baseline and October 15 captured dashboard image have matching 1440×948 dimensions but about **6.42%** pixels differ beyond per-pixel RGB-distance 45. This is a visual approval issue until reviewed, **not proof of a functional Admin failure**. Do not auto-update approved baselines; save failure image at `test-results/admin-visual-dashboard-desktop.png`.
- User-side Docker operation was local only. No real payment, SMS, WooCommerce production write or Production deployment occurred.

**Phase 1 remaining:** inspect the Admin dashboard visual change against the approved current Admin design, approve intentional changes with updated reference snapshots or fix confirmed regressions, then rerun full Admin quality. Continue external-provider and real-environment release acceptance in the separate eight Class-D gates.

**Local evidence:** `.local/audits/phase1-2026-10-15/integration-retry.log`, `e2e-docker-retry.log`, `admin-quality-docker-retry.log`, and stored UI screenshot.

## Phase 1 fix worktree — Admin Shipping and route accessibility

- Fixed `shipping.listRules` SQL projection: the Tipax parcel dimensions were part of the public response type but omitted from the SELECT, leaving undefined fields and causing internal errors in Admin Shipping. The projection now reads `length_cm`, `width_cm` and `height_cm` explicitly.
- Added database-backed rollback-only Integration coverage asserting non-null parcel dimensions and the nullable provider-specific contract. **34/34 Integration tests PASS**, including the migration validator.
- Extended authenticated Admin QA from five to ten critical routes: added Data Quality, Access, Shipping, Shipments and Blog Articles.
- Corrected the accessibility audit to recognize native wrapping `<label>` elements (especially capability checkboxes).
- The Admin QA now fails on HTTP 5xx from protected Admin APIs instead of reporting AX success while background requests fail. An explicit `--accessibility-only` mode runs authenticated AX checks **without claiming visual acceptance**.
- **Authenticated Admin accessibility-only PASS** with no captured Admin API 5xx after the Shipping query fix.
- **Visual regression remains under design review:** the 2026-10-03 golden images predate later logo, navigation and typography decisions and the environment contains changing seeded counts; golden screenshots were intentionally not overwritten.

This worktree does not contact production providers or mutate WordPress. Production sale policy, migration and launch gates remain separate.
