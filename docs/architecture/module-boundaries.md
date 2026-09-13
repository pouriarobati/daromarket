# Phase 04 module boundaries

Status: foundation implementation contract; approved boundaries extracted from ADR0002/0003/0009/0010. Executable enforcement is implemented and passed final validation. No previous ADR is replaced.

| Consumer | Allowed production imports | Forbidden |
| --- | --- | --- |
| apps/storefront | api-client, api-contracts types, React/Next | apps/api, Admin internals, pg/Kysely/pg-boss/S3 SDK, server secrets |
| apps/admin | api-client, api-contracts types, React/Router | Storefront internals, apps/api, database/storage adapters, server secrets |
| apps/api HTTP + worker entrypoints | private backend foundation, api-contracts, approved server dependencies | UI source, API client for local business coordination |
| packages/api-client | api-contracts type exports, native fetch | framework/database dependencies, server config |
| packages/api-contracts | canonical OpenAPI/JSON Schema and generated types | apps, persistence, framework decorators, secrets |
| packages/tooling | Node facilities and developer tool configurations | production domain/data ownership |

Worker is a second entrypoint of apps/api and shares its artifact, dependencies and private foundation. Do not create apps/worker or duplicate backend modules. No empty domain/shared-database/auth/presentation packages. Actual business owners and workflows will be added only under the approved backend boundaries in a later phase.

Contract schemas have one source in api-contracts; generated client types are derived and checked for drift. Backend runtime validation consumes those schemas. UI imports transport/contracts only. Storefront server rendering does not create a privileged path to persistence.

Each package declares explicit dependencies. Relative imports cannot cross package roots; exports expose only supported package surfaces. Tooling checks the package graph, production import graph and cycles, including dynamic imports. TypeScript path mappings and re-export barrels cannot bypass ownership. Shared tooling is a development dependency only.

Environment access is allowed only in documented configuration/entrypoint/tooling boundaries. API and worker share a private validated server config; client bundles do not receive database, storage or telemetry credentials. Public UI configuration has a separate allowlist. Tests may inject configuration without live credentials.

Foundation acceptance executed positive/negative import-boundary fixtures, all workspace typechecks and production builds successfully. Future feature architecture conformance adds domain ownership and application transaction rules; the current technical graph does not prove commerce invariants.


The migration CLI is the only production-source exception for nonliteral imports: it loads closed, validated migration filenames from its private migration directory. Public frontend contract imports are type-only. Path aliases cannot bypass workspace exports, and process/import-meta aliases outside configuration are rejected. Local orchestration strips inherited DARO_/VITE_/NEXT_PUBLIC_ variables before applying the specific private/public profile.
