# Recommended technology baseline

Phase 02, hardened 2026-09-11. **Core architecture approved in the subsequent architectural review; version families selected for subsequent design.** This is not business-policy, final-design, exact-version or deployment approval. Preserve the first-party modular monolith, monorepo and independent applications; do not reopen the approved core without new contradictory evidence. Options and revisit conditions are in [evaluation](technology-evaluation.md); official lifecycle evidence and compatibility limits are in [research](technology-research.md).

| Layer | Technology / version family | Responsibility / why selected | Trade-off / must NOT be used for |
| --- | --- | --- | --- |
| Application language | TypeScript 6.x initial compiler | Shared typed application ecosystem with stable compiler API tooling | Runtime validation still required; not money arithmetic or authorization proof; later compiler requires the migration gate below |
| Server runtime | Node.js 24 LTS | Storefront/API/worker execution with support runway | Bound event-loop/CPU work; no unsupported Current-only runtime |
| Repository | pnpm 12 workspaces | One lockfile, explicit package boundaries, independent app CI | Exact package-manager pin follows compatibility verification; no Nx/Turbo initially or coupled live deployments |
| Storefront | Next.js 16 App Router + React 19.3 | SSR crawlable commerce HTML, metadata, controlled client JS, portable Node hosting | Active security/cache maintenance; no DB/domain access or pure client SPA for indexable pages |
| Admin | React 19.3 + Vite 8.3 + React Router 8.3 client/data mode | Separate static operational UI; forms, tables, URL state | Must build first-party workflows; no browser-only permission enforcement |
| Backend | NestJS 12 + Fastify 5 | Structured module/application/adapter boundaries, guards and REST lifecycle | Framework ceremony and adapter compatibility; not mandatory CQRS/event sourcing/microservices |
| Transactional DB | PostgreSQL 18 | Owned commerce/identity/audit data, constraints and transactions | Central failure/capacity boundary; not large image blobs or analytics event lake |
| SQL access | Kysely 0.29 + node-postgres 8 | Typed explicit SQL and controlled migrations | SQL skill and schema type discipline required; no auto-destructive sync/eager object graph |
| API / contracts | REST; OpenAPI 3.1, JSON Schema 2020-12 | Independent HTTP contracts, schemas and validation ownership | Not latest-spec chasing; no generic arbitrary database CRUD |
| Contract tooling | openapi-typescript 7, Ajv 8, native fetch | Generated types/client transport + backend runtime schema validation | Generated TS is not runtime enforcement; no runtime backend source import |
| Search | PostgreSQL 18 pg_trgm + first-party normalization | Persian retrieval projection, typed facets and authoritative offer joins | Limited linguistic relevance/autocomplete; no search-owned stock/price truth |
| Cache | Request-local memoization + immutable HTTP/CDN assets | Remove duplicate request work and accelerate static delivery | Higher dynamic origin load; no mutable offer/page or private-response shared cache |
| Jobs | pg-boss 12 + transactional outbox | Durable processing/retry and independent worker concurrency | DB capacity and queue schema maintenance; not exactly-once financial effect guarantee |
| Media | S3-compatible storage/CDN + Sharp 0.35 | Private original/quarantine, validated derivatives, responsive delivery | Provider contract unselected; no credentials in Admin or arbitrary image proxy |
| Identity | First-party PostgreSQL opaque sessions, separate realms | Customer/staff revocation and explicit authentication/authorization | Own security maintenance; no ready-made commerce/CMS authority or frontend JWT trust |
| Authorization / audit | First-party capability RBAC + append Audit | Least privilege and accountable operations | Role bundles need business validation; not raw role-name switches or editable logs |
| Observability | OpenTelemetry JS API 1 / stable SDK 2 + JSON logs | Stable server traces/metrics, correlated errors and private export | Sink procurement/retention pending; no experimental browser/log SDK requirement or PII export |
| Deployment | Linux OCI images, Docker Engine 29 | Vendor-portable application execution on regional infrastructure | Host/OS patching, failover and backup remain operational work; no mandatory Vercel/Kubernetes |

## Version family selection and exact pinning

**Phase 02 selects supported major/version families. Phase 04 Bootstrap resolves and pins exact dependency versions only after an explicit compatibility matrix passes, before any application feature development starts.** Table entries such as Next 16, React 19.3 or Kysely 0.29 define the reviewed family, not a tested dependency set or exact install command. Patch numbers in the research register are historical evidence, not bootstrap pins. There is no manifest/lockfile yet, and this correction task must not create one or install dependencies.

During an explicitly authorized Phase 04 compatibility spike, propose an exact stable supported candidate set, record peer/engine requirements and advisories, and test that same set on the intended Node/Linux container target and developer/CI environments. Pin the package manager too. Commit the accepted exact versions and transitive resolution through the pnpm lockfile, with matching manifest/package-manager declarations and base-image/runtime evidence. Repeat a clean frozen-lockfile install/build using the accepted lockfile. Production bootstrap must never silently resolve `latest`, floating container tags or an unreviewed version family. Any changed candidate invalidates affected matrix results and must be reverified before feature work.

### TypeScript compiler policy

Keep **TypeScript 6.x** as the initial implementation compiler unless the compatibility spike proves a later compiler fully supports the required toolchain. TypeScript 7.0 is native and stable, but lacks the programmatic compiler API expected by parts of the TypeScript tooling ecosystem; stability of the compiler release alone does not establish lint/generator/framework integration. See the recorded [official TypeScript rationale](technology-research.md).

Evaluate **TypeScript 7.1+** only when a stable programmatic API is available, lint/tooling ecosystem compatibility is confirmed, Next/Nest/build tools work with it, and representative compilation/type/emit fixtures show no semantic or type regressions. Record the spike evidence and update [ADR 0019](../decisions/0019-language-runtime.md). Do not upgrade merely because a newer major exists; a future release number is not proof those conditions have been met.

### Mandatory Phase 04 compatibility matrix

The Bootstrap owner must record exact versions, platform/image, commands, results and evidence for every row; the backend/frontend/tooling owners review their intersections. A version list without executed evidence is not a PASS. These checks are **required future work, not executed in Phase 02 or delegated to UI implementation**.

| Compatibility intersection | Required spike evidence before feature development |
| --- | --- |
| Node.js + pnpm + complete dependency graph | Exact engine/peer constraints satisfied, allowed lifecycle/native installs succeed, clean install and repeated frozen-lockfile install succeed without silently ignoring incompatibilities |
| TypeScript + workspace/module settings | All representative Storefront/Admin/API/worker and generated-client TypeScript compilations succeed; ESM/module resolution and declaration boundaries work |
| Next.js + React/ReactDOM + Node/TypeScript | Aligned React peers; Next production build and production server SSR smoke succeed, including selected metadata/server-component behavior |
| React/ReactDOM + Vite + React Router + TypeScript | Admin production build and served client/data-route smoke succeed with the exact Router and Vite plugin versions |
| NestJS core/platform + Fastify + Node/TypeScript | Compatible core/platform/plugin versions; Nest/Fastify startup, health route and clean shutdown succeed |
| OpenAPI tooling + TypeScript | Reviewed OpenAPI 3.1 source is validated/bundled reproducibly, generated OpenAPI artifact and openapi-typescript client types succeed and compile; no second decorator-owned schema source |
| Ajv + OpenAPI/JSON Schema integration | Correct 2020-12 dialect/format setup works inside Nest/Fastify; valid and invalid request/response fixtures prove runtime validation and safe errors |
| PostgreSQL + node-postgres + Node | Connection/authentication, transaction commit/rollback and connection release succeed against the selected exact PostgreSQL patch and target environment |
| Kysely + node-postgres + PostgreSQL + TypeScript | Typed representative query compiles/executes; a disposable spike migration executes with the controlled migrator and is recorded; runtime role cannot perform DDL |
| pg-boss + PostgreSQL + Node | Reviewed queue schema initialization with migration credentials, runtime start/enqueue/consume/retry/shutdown succeed; automatic runtime migrations stay disabled; no assumed business-transaction atomicity |
| OpenTelemetry API/SDK + instrumentation/exporters + Node/Nest/Fastify | Exact compatible stable server components initialize in correct order, emit a test trace/metric and shut down cleanly; export outage cannot block API startup/work |
| Testing/linting tooling + TypeScript + build tools | Exact linter/parser/plugins, test runner and any browser/integration tooling are named and exercised; lint, type-aware rules and representative unit/integration tests work with the chosen compiler |
| Sharp + Node + target Linux image | Native install, bounded image decode/transform and runtime load succeed on the intended CPU/libc target |

An incompatibility is a blocking Bootstrap defect. Resolve it within the approved families where possible, record the resolution and rerun affected checks plus the reproducible install gate. A consequential family change needs new evidence and an updated ADR. Feature work begins only after the full matrix passes; this technical gate neither resolves business freeze questions nor authorizes production capture/deployment. Later upgrades use the same compatibility discipline. Families without fixed LTS require owned maintenance/advisory review, not an invented support lifetime.

## MVP-required infrastructure

Regional TLS ingress, Storefront and API Node process capacity, static Admin delivery, backend worker capacity, private PostgreSQL with pg_trgm/job schemas, S3-compatible storage, static/media CDN delivery, environment-scoped secret management, backups/restore capability and private observability/alerting sink. Compatible payment and notification endpoints become required when their business-approved flows are implemented; provider identities/contracts remain unselected. Logical roles can share infrastructure initially according to capacity and isolation analysis; this is not a demand for one VM per box.

## Deferred until justified

Redis/distributed application cache; dedicated search engine; Kafka or other separate event broker; Kubernetes/service mesh; independent domain microservices; database sharding; generalized event sourcing/CQRS framework; remote build cache/orchestrator; advanced analytics warehouse; additional image transforms, hosted auth or SSO, and a large shared UI component framework. Read replicas/standby are decided by actual availability and workload requirements, not categorically excluded from launch. Batch/expiry/multi-location capabilities are **business-gated**, not casually deferred if required for permitted sales.

Approved final designs are absent: no final Design System or pixel-level Storefront/Admin implementation can be approved from this stack. Payment provider, seller model, inventory master/lot scope, finance/shipping/guest rules and infrastructure commitments remain explicit [questions](open-question-impact.md). These boundaries allow Phase 03 to begin; dependent model/contracts cannot be finalized by guessing.
