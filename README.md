# Daromarket

## Project

Daromarket next-generation commerce platform. The existing production website is [daromarket.com](https://daromarket.com/).

## Current phase

Phase 15 is **Complete (PASS) for staging smoke / recovery rehearsal tooling; real staging and production remain environment-gated**: [implementation](docs/implementation/phase-15-staging-recovery.md) and [validation](docs/testing/phase-15-validation.md) record an explicit GET-only staging smoke contract plus an isolated local/test PostgreSQL dump→restore rehearsal. No application, database schema, infrastructure, dependency or production environment is changed. Actual staging origins, ingress noindex/access control, provider PITR and approved RPO/RTO remain deployment/owner gates.

Phase 14 is **Complete (PASS) for launch-preflight tooling; target production launch remains BLOCKED**: [implementation](docs/implementation/phase-14-launch-preflight.md) and [validation](docs/testing/phase-14-validation.md) add an executable repository/environment launch preflight, machine-readable Class-D blocker registry, distinct identity-key enforcement and verified production OCI artifact builds. API tests pass 11/11; backend/Storefront/Admin images build as non-root `node` runtimes. `--assert-launchable` intentionally fails while eight owner-controlled Class-D gates remain open. No production deployment, secrets, provider mutation or database migration is performed.

Phase 13 is **Complete (PASS) for the evidence-bound SEO migration/redirect-map preparation subset**: [implementation](docs/implementation/phase-13-seo-migration.md) and [validation](docs/testing/phase-13-validation.md) cover all 89 preserved Phase 01 URL samples with explicit preserve/redirect/defer/quarantine dispositions. Only the observed-equivalent legacy sitemap index alias is activated in application code (`/sitemap_index.xml` → `/sitemap.xml`, 308); Product/Category/Brand/content/search/utility mappings remain evidence-gated rather than guessed. Q-SEO-01/Q-SEO-02, source identity exports, production ingress cutover and Search Console remain launch gates.

Phase 12 is **Complete (PASS) for the supported single-select Brand facet/filter subset**: [implementation](docs/implementation/phase-12-brand-facet-filter.md) and [validation](docs/testing/phase-12-validation.md) record Category/Search `brandId` filtering, disjunctive active-Brand counts, selected-zero recovery, SSR URL state and filtered Category noindex/canonical policy. Storefront tests pass 50/50, real integration 7/7, production build and Chrome Shell/Search/Product Discovery browser suites pass. Multi-select, availability/attribute/discount facets, indexable faceted landings and production-scale facet caching remain separate gates.

Phase 11 is **Complete (PASS) for the current Product / Category / Brand Technical SEO sitemap/robots subset**: [implementation](docs/implementation/phase-11-technical-seo.md) and [validation](docs/testing/phase-11-validation.md) record authoritative API-owned sitemap eligibility, dynamic no-store `/robots.txt`, `/sitemap.xml` and owner partitions, noindex exclusion, outage-safe 503 behavior, and the Phase 10 Brand-navigation production-path correction. Contract generation, API lint/typecheck and 8 tests, Storefront lint/typecheck and 45 tests, 7 real integration tests, production build plus Chrome Shell/Search/Product Discovery suites pass. Home/Content sitemap membership, `lastmod`, final SEO migration/redirect mapping, Search/facet entries and Search Console/deployment remain separate gates.

Phase 10 is **Complete (PASS) for the supported Homepage Brand-discovery subset**: [implementation](docs/implementation/phase-10-home-brand-discovery.md) and [validation](docs/testing/phase-10-validation.md) record API-ordered Brand shortcuts from the existing `storefront.navigation` aggregate, native SSR links, independent Category/Brand empty behavior, shared responsive grid tokens and No-JS browser evidence. Storefront lint/typecheck, 41 Node tests, production build and the Chrome Shell/Home browser suite pass. Brand logos/curation, Home merchandising/SEO composition, facets and Cart/Checkout remain separate gates.

Phase 09 is **Complete (PASS) for the supported Brand archive/listing subset**: [implementation](docs/implementation/phase-09-brand-plp.md) and [validation](docs/testing/phase-09-validation.md) record the public Brand PLP endpoint, SSR Brand route rendering, authoritative ProductCard hydration, pagination, Phase 08 price sorting and sorted-variant SEO policy. Contract generation, API lint/typecheck and 8 tests, Storefront lint/typecheck and 40 tests, 7 real integration tests, production build and Chrome Shell/Search/Product Discovery suites pass. Brand facets/logo/editorial merchandising, broader filters, Cart/Checkout and production-scale SLOs remain separate gates.

Phase 08 is **Complete (PASS) for the supported server-side Product Discovery price-sorting subset**: [implementation](docs/implementation/phase-08-discovery-sorting.md) and [validation](docs/testing/phase-08-validation.md) record authoritative `priceAsc`/`priceDesc` ordering for Category and Search, SSR URL state, Category sort `noindex`/deterministic canonical behavior and responsive browser evidence. Contract generation, API lint/typecheck and 8 tests, Storefront lint/typecheck and 37 tests, 7 real integration tests, production build and Chrome Shell/Search/Product Discovery suites pass. Facets/filters, explicit newest semantics, discount merchandising, Cart/Checkout and production-scale sort SLOs remain separate gates.

Phase 07 is **Complete (PASS) for the supported product-only Public Search subset**: [implementation](docs/implementation/phase-07-public-search.md) and [validation](docs/testing/phase-07-validation.md) record `fa-search-v1` retrieval, synchronous projection ownership, authoritative ProductCard hydration, the SSR `/search` route, native Shell Search form, explicit empty/no-results states, `noindex,follow` policy and responsive browser evidence. Contract generation, API lint/typecheck and 8 tests, Storefront lint/typecheck and 35 tests, 7 real integration tests, production build and the dedicated Chrome Search browser suite pass. At Phase 07 closure, autocomplete/suggestions, fuzzy relevance, facets/sort, content Search, indexable Search landing pages and Search analytics remained separate capability gates; Phase 08 has since activated only bounded server-side price sorting.

Phase 06G is **Complete (PASS) for the supported Homepage category-discovery subset**: [implementation](docs/implementation/phase-06g-homepage.md) and [validation](docs/testing/phase-06g-validation.md) record the server-rendered Home identity, API-ordered Category shortcuts, successful empty state and responsive/no-JS browser evidence. Storefront lint/typecheck, 32 Node tests, production build, five-width Home browser checks, Product Discovery regression, boundaries, audit and `python scripts/validate-phase06g.py` pass. Campaigns, need landings, Product collections, trust/service modules, governed content and Home SEO/composition metadata remain separate executable-contract gates. Public product Search has since been implemented in Phase 07.

Phase 06F is **Complete (PASS) for the current informational one-SKU PDP scope**: [implementation](docs/implementation/phase-06f-pdp.md) and [validation](docs/testing/phase-06f-validation.md) record exact Toman Product pricing, independent availability, safe media/fallback, preserved Product body, purchase-disabled state, responsive PDP composition and production route/SEO evidence. Storefront lint/typecheck, 29 Node tests, production build, dedicated PDP browser evidence, Product Discovery regression, boundaries, audit and `python scripts/validate-phase06f.py` pass. Cart/quantity/checkout, final consumer payable, operational variants, related Products, verified trust modules and governed health-content provenance remain separate gates. Phase 06G has since completed for the supported Homepage subset.

Phase 06E is **Complete (PASS) for the supported Production PLP subset**: [implementation](docs/implementation/phase-06e-plp.md) and [validation](docs/testing/phase-06e-validation.md) record the Category hierarchy, localized authoritative count, canonical ProductCard grid, successful-empty state, crawlable pagination/per-page canonical and route-specific query ownership. Storefront lint/typecheck, 23 Node tests, production build, targeted PLP/browser checks, Product Discovery regression, boundaries, audit and `python scripts/validate-phase06e.py` pass. Filters/sort/facet application and editorial Category copy remain gated by missing request/content contracts; no dead controls are shipped. Phase 06F has since completed for the current informational PDP scope.

Phase 06D is **Complete (PASS)**: [implementation](docs/implementation/phase-06d-product-discovery.md) and [validation](docs/testing/phase-06d-validation.md) record the canonical ProductCard, exact Storefront IRR→Toman presentation boundary, bounded real Category integration and targeted browser/accessibility evidence. Storefront lint/typecheck, 20 Node tests, production build, nine-viewport Product Discovery browser checks, existing Shell regression, workspace boundaries and the dedicated `python scripts/validate-phase06d.py` gate pass. No new dependencies, backend/API/database/Admin changes, clientification, merchandising semantics or deployment. Manual screen-reader/physical-device/cross-engine/400% zoom and pixel-baseline approval remain explicit limits. Phase 06E has since completed as a supported PLP subset.

Phase 06C is **Complete — supported Shell subset accepted (PASS)** through Phase 06C.1. Approved navigation is Home and the existing API-backed category directory; the minimal truthful Footer is accepted. Search, curated category navigation, Cart, Account, mobile bottom navigation and expanded verified Footer content remain future capabilities. See [accepted scope](docs/implementation/phase-06c-storefront-shell.md#accepted-supported-subset), [closure validation](docs/testing/phase-06c-validation.md#phase-06c1-scope-closure) and [project status](docs/project-status.md). Original PARTIAL/runtime evidence is preserved; closure changed documentation only. Run `python scripts/validate-phase06c.py` for lightweight documentation/preservation validation. No new runtime changes, dependencies or commits. At 06C closure time the next gate was **06D.0**; that statement is historical and 06D has since completed. The following phase records are historical.

Phase 06B is **Complete (PASS)**: Storefront-local tokens, responsive/RTL/focus styles, native controls and feedback primitives. See [implementation](docs/implementation/phase-06b-ui-foundation.md), [targeted validation](docs/testing/phase-06b-validation.md) and [project status](docs/project-status.md). No new dependencies or commerce changes. Next: **06C - Production Storefront Shell**, requiring separate authorization. Reproduce the scoped offline gate with `python scripts/validate-phase06b.py`; runtime/browser commands are in the validation report. The following earlier phase records are historical.

Phase 06A is **Complete after canonical specification recovery (Phase 06A.2 PASS)**. The [canonical design specification](docs/design/canonical-design-principles.md) combines recovered UX/UI requirements with current architecture and explicit new token recommendations. Final PNG/Figma remain unavailable; no historical pixel matching or Admin final visual design is claimed. See [revalidation](docs/testing/phase-06a-validation.md#phase-06a2-revalidation) and [implementation plan](docs/implementation/design-implementation-plan.md). Next: **06B - Production Design System & UI Foundations**, ready for separate implementation authorization. This phase changes documentation only; use `python scripts/validate-phase06a2.py`. Original Phase 06A PARTIAL and Phase 05 runtime PASS remain historical evidence.

Phase 05 is **Complete (PASS)** and implements the authorized first Product vertical slice: real staff authentication ? Catalog ? Media/Pricing/Inventory/SEO ? publication ? SSR Storefront. Executed evidence is recorded in [Phase 05 validation](docs/testing/phase-05-validation.md); [operations and secure provisioning](docs/implementation/phase-05-operations.md) describe reproduction. Phase 04 remains Complete (PASS), and approved Phase 03/03.5 inputs are preserved. Final design assets remain unavailable. Cart, Checkout, Payment and customer identity are outside this slice.

## Product direction

The future system will consist of a Daromarket-owned Storefront, Backend/API, commerce domain model, and Admin/Backoffice. An off-the-shelf commerce backend or CMS must not become the authoritative system. The [selected baseline](docs/architecture/technology-stack.md) uses separate Storefront/Admin/API apps around a modular monolith; [target architecture](docs/architecture/target-architecture.md) explains the boundaries.

## Source of Truth

Resolve this design handoff using current approved architecture/ADRs, current domain/API contracts, validated Phase 05 behavior, recovered UX/UI specification, relevant historical site evidence, then explicit new recommendations. See the [design policy](docs/design/source-of-truth.md). No final PNG/Figma assets are supplied. [DDR-0001](docs/decisions/design/0001-canonical-recovered-specification.md) defines the canonical alternative and future change control; Admin final visuals remain separate.

## Documentation

- [Project status](docs/project-status.md)
- [Approved Git / Feature Branch / Rebase / Localhost release workflow](docs/operations/git-workflow.md)
- [Current-state summary](docs/current-state.md), [business capabilities](docs/business-capabilities.md), and [requirements traceability](docs/requirements/traceability.md)
- [Architecture](docs/architecture/README.md) and [decisions](docs/decisions/README.md)
- [Domain model](docs/domain/domain-map.md), [relational model](docs/data/relational-model.md), [API contracts](docs/api/conventions.md), [events](docs/contracts/events.md) and [Search](docs/contracts/search.md)
- [Admin capabilities](docs/security/admin-permissions.md), [first product slice](docs/implementation/product-vertical-slice.md), [Phase 04 entry gate](docs/implementation/phase-04-entry.md) and [Phase 03 validation](docs/testing/phase-03-validation.md)
- [Design manifest](docs/design/design-manifest.md) and [coverage](docs/design/coverage.md)
- [Discovery](docs/discovery/README.md) and [requirements](docs/requirements/README.md)
- [SEO](docs/seo/README.md) and [testing](docs/testing/README.md)
- [Design references](references/design/README.md), [current-site references](references/current-site/README.md), and [external references](references/external/README.md)
- [Agent instructions](AGENTS.md) and [scripts](scripts/README.md)

## Run the Product slice

Prerequisites: Node 24.21.0, pnpm 12.3.4 and Docker Engine 29 with Compose v2 (Linux containers). Exact pins and reviewed exceptions are in the [compatibility matrix](docs/implementation/technology-compatibility.md). On Windows, dot-source ./scripts/foundation/bootstrap-windows.ps1 in PowerShell; it downloads a checksum-verified Node archive and installs exact pnpm into ignored .tools. On other platforms, install the exact Node release and run npm install --global pnpm@12.3.4. Do not use the machine's older Node version or an unpinned package manager.

From a fresh checkout with these tools on PATH:

```text
pnpm install --frozen-lockfile
pnpm env:init
pnpm infra:up
pnpm db:prepare
pnpm db:migrate
pnpm db:status
pnpm provision:references
pnpm build
pnpm dev
```

The first initialization creates random credentials in ignored .local. It refuses to overwrite them. Keep that directory while the matching Docker volumes exist. infra:up starts PostgreSQL development/test instances on loopback57542/57543 and Garage S3 on loopback53900, then idempotently provisions separate migrator/runtime accounts. db:prepare installs pg_trgm and the pg-boss technical schema with the owner account. db:migrate applies the five reviewed Phase 05 migrations plus the reviewed Phase 07 Search normalization-label migration; no empty baseline is introduced. env:init also creates private identity keys once. provision:references creates technical references without Products or staff; deliberate staff provisioning is documented in the operations guide. infra:down stops services and preserves volumes. No command automatically resets data.

pnpm dev builds and supervises all four processes. It uses the compiled production artifacts, with restart by rerunning the command; hot reload is not claimed. Individual artifact commands are pnpm start:api, pnpm start:worker, pnpm start:storefront and pnpm start:admin. Storefront is http://localhost:3000, Admin http://localhost:4173, API http://127.0.0.1:3100/api/v1/health/live and worker's private health listener http://127.0.0.1:3101/health/live. API/worker readiness checks the database and expected technical schema; liveness does not require the database. The former technical pages remain under /foundation. Product and Category pages use real current API data; Admin login requires deliberate staff enrollment. Production/test authentication requires a real TOTP code; the checked-in local development setup may explicitly enable a localhost-only password login convenience.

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
python scripts/validate-phase05.py
git diff --check
```

pnpm check runs the Node-based full gate in order and fails on a missing workspace/test/tool or failed stage. Integration requires infra:up, db:prepare and db:migrate first; missing services never turn tests into skips. pnpm clean removes only verified generated output paths, preserving dependencies, private configuration and databases. pnpm format formats only the foundation source/configuration scope, preserving original design/reference bytes.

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
apps/storefront   Next App Router SSR Product/Category pages
apps/admin        React/Router/Vite staff Catalog management
packages/api-contracts  canonical OpenAPI + generated schema/types
packages/api-client     native fetch typed transport
packages/tooling        shared strict TypeScript and ESLint configuration
infrastructure          local Compose and digest-pinned Docker targets
scripts/foundation      portable orchestration and boundary checks
```

Docker targets backend, storefront and admin produce separate non-root runtime images. Backend's default argument is api; passing worker uses the identical artifact. Storefront uses Next standalone output behind its bounded first-party renderer gateway, preserving actual 404/503 status. Admin uses a bounded same-origin first-party proxy for the authorized Admin API, health and sanitized image reads; runtime configuration and ingress limits are documented in the Phase 05 operations guide. No application/runtime image contains local secrets or test fixtures. Runtime credentials are injected by the operator; no real deployment is configured.

[Dependency review](docs/security/dependency-baseline.md), [ADR conformance](docs/testing/architecture-conformance-phase-04.md), [module boundaries](docs/architecture/module-boundaries.md), [Phase 03.5 decisions](docs/requirements/phase-03-5-decision-closure.md) and [first Product slice](docs/implementation/product-vertical-slice.md) explain the next implementation constraints. Phase05 technical entry is PASS for Admin → Catalog → Publish → Storefront; approved final designs are still required for production visual work. Historical validators retain their original phase/change scopes; their prior PASS records are not new runtime results.
