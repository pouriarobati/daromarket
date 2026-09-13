# Daromarket

## Project

Daromarket next-generation commerce platform. The existing production website is [daromarket.com](https://daromarket.com/).

## Current phase

Phase 04 executable foundation is Complete (PASS). Exact compatibility candidates were tested in an isolated spike, the spike was removed, and clean Windows/Linux foundation validation passed. See [validation](docs/testing/phase-04-validation.md) for actual results. Phase 03/03.5 contracts and the original 20 ADRs remain preserved. There are no commerce features, authentication flows, real payments or approved production UI in this bootstrap.

## Product direction

The future system will consist of a Daromarket-owned Storefront, Backend/API, commerce domain model, and Admin/Backoffice. An off-the-shelf commerce backend or CMS must not become the authoritative system. The [selected baseline](docs/architecture/technology-stack.md) uses separate Storefront/Admin/API apps around a modular monolith; [target architecture](docs/architecture/target-architecture.md) explains the boundaries.

## Source of Truth

Resolve project questions using this hierarchy:

1. Approved project decisions.
2. Approved final design assets for visual UI.
3. Documented business requirements.
4. Observed existing Daromarket behavior.
5. Explicit assumptions.

See the [design policy](docs/design/source-of-truth.md). No approved final design assets have been supplied. Current-site observations are documented separately from proposed future requirements and explicit assumptions.

## Documentation

- [Project status](docs/project-status.md)
- [Current-state summary](docs/current-state.md), [business capabilities](docs/business-capabilities.md), and [requirements traceability](docs/requirements/traceability.md)
- [Architecture](docs/architecture/README.md) and [decisions](docs/decisions/README.md)
- [Domain model](docs/domain/domain-map.md), [relational model](docs/data/relational-model.md), [API contracts](docs/api/conventions.md), [events](docs/contracts/events.md) and [Search](docs/contracts/search.md)
- [Admin capabilities](docs/security/admin-permissions.md), [first product slice](docs/implementation/product-vertical-slice.md), [Phase 04 entry gate](docs/implementation/phase-04-entry.md) and [Phase 03 validation](docs/testing/phase-03-validation.md)
- [Design manifest](docs/design/design-manifest.md) and [coverage](docs/design/coverage.md)
- [Discovery](docs/discovery/README.md) and [requirements](docs/requirements/README.md)
- [SEO](docs/seo/README.md) and [testing](docs/testing/README.md)
- [Design references](references/design/README.md), [current-site references](references/current-site/README.md), and [external references](references/external/README.md)
- [Agent instructions](AGENTS.md) and [scripts](scripts/README.md)

## Run the technical foundation

Prerequisites: Node 24.21.0, pnpm 12.3.4 and Docker Engine 29 with Compose v2 (Linux containers). Exact pins and reviewed exceptions are in the [compatibility matrix](docs/implementation/technology-compatibility.md). On Windows, dot-source ./scripts/foundation/bootstrap-windows.ps1 in PowerShell; it downloads a checksum-verified Node archive and installs exact pnpm into ignored .tools. On other platforms, install the exact Node release and run npm install --global pnpm@12.3.4. Do not use the machine's older Node version or an unpinned package manager.

From a fresh checkout with these tools on PATH:

```text
pnpm install --frozen-lockfile
pnpm env:init
pnpm infra:up
pnpm db:prepare
pnpm db:migrate
pnpm db:status
pnpm build
pnpm dev
```

The first initialization creates random credentials in ignored .local. It refuses to overwrite them. Keep that directory while the matching Docker volumes exist. infra:up starts PostgreSQL development/test instances on loopback57542/57543 and Garage S3 on loopback53900, then idempotently provisions separate migrator/runtime accounts. db:prepare installs pg_trgm and the pg-boss technical schema with the owner account. db:migrate currently reports no application migrations; it creates no empty baseline or commerce tables. infra:down stops services and preserves volumes. No command automatically resets data.

pnpm dev builds and supervises all four processes. It currently uses the production technical artifacts, with restart by rerunning the command; hot reload is not claimed. Individual artifact commands are pnpm start:api, pnpm start:worker, pnpm start:storefront and pnpm start:admin. Storefront is http://127.0.0.1:3000, Admin http://127.0.0.1:4173, API http://127.0.0.1:3100/api/v1/health/live and worker's private health listener http://127.0.0.1:3101/health/live. API/worker readiness checks the database and expected technical schema; liveness does not require the database. The two frontend pages only display technical service availability and noindex metadata.

The local scripts load separate api/worker/storefront/admin/test/migration profiles. The API/worker profiles never contain migration or bootstrap credentials. Test credentials target only daromarket_test with exact test roles and an allowed local hostname. Production runs use externally supplied environment variables and compiled artifacts directly; production database TLS verify-full and S3 HTTPS are required. See the app .env.example files; never place secrets in VITE_* or NEXT_PUBLIC_*.

## Verify

```text
pnpm contracts:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
pnpm build
pnpm test:e2e
pnpm format:check
pnpm audit
python scripts/validate-foundation.py
git diff --check
```

pnpm check runs the Node-based full gate in order and fails on a missing workspace/test/tool or failed stage. Integration requires infra:up and db:prepare first; missing services never turn tests into skips. pnpm clean removes only verified generated output paths, preserving dependencies, private configuration and databases. pnpm format formats only the foundation source/configuration scope, preserving original design/reference bytes.

The browser command requires Playwright1.63.0's Chromium. You may install it explicitly with pnpm exec playwright install chromium. If the CDN is unavailable, the reproducible Linux alternative includes the pinned browser and explicitly replaces its default Node with24.21:

```text
docker build -f infrastructure/Dockerfile --target validation -t daromarket-foundation-validation .
```

Run that image with .local mounted read-only at /workspace/.local and connect it to the Compose network daromarket-foundation_default. On PowerShell:

```powershell
docker run --rm --network daromarket-foundation_default --mount "type=bind,source=$PWD/.local,target=/workspace/.local,readonly" daromarket-foundation-validation
```

On POSIX shells use the same command with "$PWD/.local". The validation image copies the final repository/build, not spike artifacts. Its default pnpm check includes unit, integration, builds and real Chromium checks. PostgreSQL/S3 connections alone use Compose service DNS and container ports; application-to-application checks stay within the validation container. The [CI workflow](.github/workflows/ci.yml) runs the same portable commands with read-only repository permissions and no production secrets or deployment.

## Build artifacts and layout

```text
apps/api          Nest/Fastify API + worker, one dist artifact
apps/storefront   Next App Router SSR technical shell
apps/admin        React/Router/Vite static technical shell
packages/api-contracts  canonical OpenAPI + generated schema/types
packages/api-client     native fetch typed transport
packages/tooling        shared strict TypeScript and ESLint configuration
infrastructure          local Compose and digest-pinned Docker targets
scripts/foundation      portable orchestration and boundary checks
```

Docker targets backend, storefront and admin produce separate non-root runtime images. Backend's default argument is api; passing worker uses the identical artifact. The Storefront uses Next standalone output. Admin uses a small first-party static server that proxies only technical health reads to DARO_API_ORIGIN; it is not a general commerce/API gateway. No application/runtime image contains local secrets or test fixtures. Runtime credentials are injected by the operator; no real deployment is configured.

[Dependency review](docs/security/dependency-baseline.md), [ADR conformance](docs/testing/architecture-conformance-phase-04.md), [module boundaries](docs/architecture/module-boundaries.md), [Phase 03.5 decisions](docs/requirements/phase-03-5-decision-closure.md) and [first Product slice](docs/implementation/product-vertical-slice.md) explain the next implementation constraints. Phase05 technical entry is PASS for Admin → Catalog → Publish → Storefront; approved final designs are still required for production visual work. Historical validators retain their original phase/change scopes; their prior PASS records are not new runtime results.
