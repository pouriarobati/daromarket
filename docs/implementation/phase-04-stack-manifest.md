# Phase 04 approved stack extraction

Date: 2026-09-12. Status: exact set accepted after the isolated Windows/Linux compatibility matrix passed; final repository clean validation PASS on2026-09-13. [Phase 02 stack](../architecture/technology-stack.md) and the existing20 ADRs remain authoritative. Phase 03.5 entry was verified with python scripts/validate-domain-contracts.py before Phase 04 changes: PASS (47 documents,156 operations,40 capabilities,90 conceptual tables,A/B=0). The working tree contains the expected uncommitted Phase03/03.5 additions; no reset/commit/remote mutation was performed. [Input hashes](../testing/phase-04-input-snapshot.json) preserve entry references.

| Concern | Approved technology / family | ADR / architecture | Required? | Exact version selected? |
| --- | --- | --- | --- | --- |
| Runtime | Node24 LTS | ADR0019 | yes | accepted24.21.0; host24.12.0 is not the final pin |
| Package manager/workspace | pnpm12 workspaces; no Nx/Turbo | ADR0003 | yes | accepted12.3.4 |
| Language | TypeScript6.x | ADR0019 | yes | accepted6.0.3; no downgrade or TS7 migration |
| Storefront | Next16 App Router; React/ReactDOM19.3 | ADR0004 | yes | accepted16.3.5 /19.3.0 |
| Admin | React19.3, Vite8.3, React Router8.3 client/data mode | ADR0005 | yes | accepted19.3.0 /8.3.0 /8.3.1 |
| API / worker | Nest12 + Fastify5; worker same backend artifact | ADR0002/0006 | yes | accepted12.0.1 /5.12.4 |
| Database | PostgreSQL18 | ADR0007 | yes | accepted18.6-bookworm with verified digest in matrix |
| SQL / migrations | Kysely0.29 + pg8; reviewed backend-private migrator, separate DDL credential | ADR0008 | yes | accepted0.29.5 /8.23.0; built-in Kysely Migrator accepted implementation of approved strategy |
| External contracts | REST/OpenAPI3.1, JSON Schema2020-12 | ADR0009/0010 | yes | specification3.1.2; no commerce contracts generated yet |
| Generation / validation | openapi-typescript7, Ajv8, native fetch | ADR0010 | yes | accepted7.13.0 /8.20.0; generator's TS5 peer exception passed real TS6 generation/compile |
| Jobs / relay | pg-boss12 execution; transactional Outbox remains separate | ADR0016 | yes | accepted12.19.1 (12.31.0 rejected: declaration defect); queue infrastructure only |
| Search | PostgreSQL pg_trgm, no external search service | ADR0011 | extension proof only | bundled with exact PostgreSQL image |
| Cache | request-local/immutable assets only, no Redis | ADR0012 | constraint | no extra package |
| Object storage / images | S3-compatible client boundary, Sharp0.35 | ADR0013 | boundary and native compatibility proof | accepted Sharp0.35.4; SDK/provider distinction below |
| Identity / RBAC | first-party sessions/capabilities | ADR0014/0015 + DC35 | deferred runtime | no auth library or workflow this phase |
| Logging | structured safe JSON; no named logging package selected | deployment architecture | yes | use runtime/Node facilities candidate, no package invented as prior approval |
| Traces / metrics | OTel API1 + stable SDK2, OTLP-compatible boundary | ADR0017/deployment | yes | accepted API1.9.1, SDK2.11.0, matched OTLP HTTP exporters0.222.0 |
| Containerization | Linux OCI; Docker Engine29 | ADR0017 | yes | local observed29.1.2; image patch/digests need verification; no host upgrade performed |
| Test runner / component tests | Architecture Decision Missing (test layers required; runner unnamed) | deployment/fitness rules | yes | candidates recorded separately, no existing approval claimed |
| Browser E2E | Architecture Decision Missing (E2E required; tool unnamed) | deployment/fitness rules | yes | candidate Playwright1.63.0 |
| Lint / formatting | Architecture Decision Missing (checks required; tools unnamed) | deployment/fitness rules | yes | candidates ESLint10.10.0, typescript-eslint8.70.0, Prettier3.9.6 |
| S3 SDK / development service | Architecture Decision Missing (protocol selected, SDK/dev service unnamed) | ADR0013/0017 | yes | candidate AWS SDK client-s3 3.1131.0; no AWS production-provider selection |
| CI wrapper | Architecture Decision Missing; runner vendor explicitly unselected | deployment architecture | yes | portable repository commands first; wrapper decision explicit before adoption |
| Runtime version file / local orchestration | Architecture Decision Missing (mechanism unnamed) | ADR0003/0017 | yes | .node-version + exact engines/packageManager and Docker Compose proposed |

Missing implementation-tool decisions are explicitly recorded before selection in [ADR0021](../decisions/0021-foundation-tooling.md); they do not replace any approved runtime/framework/database family. Candidate evaluation is authorized by the Phase04 brief; accepted pins only follow executed compatibility evidence.

Only apps/storefront, apps/admin and apps/api are approved executable application roots. Worker stays within the backend artifact. packages/api-contracts, packages/api-client and packages/tooling have concrete foundation responsibilities; no empty domain/database/auth/validation/presentation packages. No commerce feature, production auth, fake product, UI design or90-table migration belongs to this phase.

The [acceptance checkpoint](technology-compatibility.md#exact-set-acceptance-checkpoint) converts the other recorded exact package candidates to accepted pins. Garage2.4.1 is local-only S3 infrastructure; Playwright1.63.0 uses its pinned browser image for reproducible Linux checks. Node test/ESLint/Prettier/SDK/CI mechanism choices are explicit in ADR0021. Final lockfile and clean repository validation PASS; see the final validation report.


The Architecture Decision Missing labels preserve what was absent at entry. Those supporting-tool selections are now explicitly accepted by ADR0021 and the executed matrix; they are not unresolved implementation blockers.
