# Phase 04 architecture conformance

Status: PASS for implemented Phase04 scope, 2026-09-13. PASS below means the implemented scope conforms; execution gates are recorded separately in [validation](phase-04-validation.md). NOT YET IMPLEMENTED means explicitly excluded business behavior, not a hidden pass.

| ADR | Foundation result | Evidence / deferred contract |
| --- | --- | --- |
| 0001 First-party ownership | PASS | First-party applications/contracts; no third-party commerce/CMS authority |
| 0002 Modular monolith | PASS | One private backend, shared API/worker artifact; no speculative services |
| 0003 Monorepo/application boundaries | PASS | Six meaningful workspaces, closed graph/import checker, separate frontends |
| 0004 Storefront SSR | PASS | Next App Router dynamic SSR technical root; production build, standalone artifact and real Chromium verification PASS |
| 0005 Dedicated Admin | PASS | React/Router/Vite static artifact and separate origin; no borrowed staff identity |
| 0006 Structured backend | PASS | Nest/Fastify ESM bootstrap, safe health/error/validation boundaries |
| 0007 PostgreSQL | PASS | PG18 local services, configured pool/TLS, isolated test database; commerce schema deferred |
| 0008 SQL/migrations | PASS | Kysely, separate migrator/runtime roles, explicit CLI, no empty application baseline |
| 0009 REST | PASS | Versioned technical health reads and Problem Details |
| 0010 Contract strategy | PASS | Canonical OpenAPI 3.1.2 / 2020-12 schemas, generated typed transport, Ajv; business routes deferred |
| 0011 Persian search | NOT YET IMPLEMENTED | pg_trgm extension/probe only; Persian normalization and retrieval projection remain contracts |
| 0012 Conservative cache | PASS | Mutable health/SSR no-store, static hashed Admin assets immutable; commerce snapshot rules deferred |
| 0013 Media | NOT YET IMPLEMENTED | Private S3 adapter and native Sharp probe only; quarantine, metadata and deletion workflow absent |
| 0014 Sessions/identity realms | NOT YET IMPLEMENTED | No auth endpoints or fake session scaffold; approved staff/customer separation retained |
| 0015 Capabilities/audit | NOT YET IMPLEMENTED | No staff mutation routes; JSON technical logs are not the business audit ledger |
| 0016 Jobs/outbox | NOT YET IMPLEMENTED | pg-boss initialization/runtime/retry foundation exists; atomic Outbox/relay/inbox/idempotent business delivery absent |
| 0017 Portable deployment | PASS | Digest-pinned Linux Docker targets and CI wrapper; no hosting or production deploy claimed |
| 0018 Time/calendar | NOT YET IMPLEMENTED | Technical logs use UTC ISO instants; no Jalali business conversion yet |
| 0019 Language/runtime | PASS | Exact Node24.21 / TS6.0.3, strict declaration checking; no TS7 migration |
| 0020 Payment integrity | NOT YET IMPLEMENTED | No gateway, capture, callback or financial schema |
| 0021 Supporting tooling | PASS | Node tests, type-aware ESLint, Prettier, Playwright, S3 SDK and local Garage; exact evidence in matrix |

No original ADR was rewritten. The import checker includes negative cases for UI persistence, relative workspace escapes, deep imports, dynamic import bypasses and environment access. Business ownership/transaction invariants will require implementation-specific conformance tests in later phases. This foundation does not prove checkout, money, stock, Outbox, search lag, RBAC or recovery correctness.
