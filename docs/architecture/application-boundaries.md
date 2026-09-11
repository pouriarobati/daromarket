# Applications, repository and runtime boundaries

Decision: **Option A — independently deployable Storefront, Admin and API in one monorepo**, with a worker process built from the API artifact. Previous state: documentation-only repository, no chosen stack. Problem: public SEO delivery and private operational workflows need different exposure, caching and release policies. Requirements: OWN-001, STO-001/002, ADMIN-WORK-001, ADMIN-SEC-001, API-001, NFR-MAINT-001.

| Criterion | A: three applications, one repository | B: Storefront/API coupled, Admin separate | C: all in one application / separate repositories |
| --- | --- | --- | --- |
| SEO | Dedicated SSR boundary and budgets | SSR works, but domain load shares lifecycle | Single app works; split repos add contract drift |
| Security / Admin | Separate hosts, cookies, bundles and API authorization | Customer rendering and commerce authority share larger surface | Single app increases accidental exposure; repositories alone add no security |
| Deployment independence | Consumer-compatible releases independently | Commerce fix forces Storefront deployment | All-in-one cannot isolate release; split repos can |
| Maintainability / team workflow | Shared review context with enforced imports | Easy initial wiring; UI/domain entanglement risk | All-in-one encourages coupling; multi-repo changes require coordination |
| Shared contracts | Versioned generated artifacts; no runtime source imports | Temptation to call domain functions from UI | Multi-repo needs publishing infrastructure immediately |
| Operations | Two server roles, static Admin and worker to operate | One less server role | All-in-one simplest hosting; separate repos increase CI plumbing |
| Caching / scaling | Storefront replicas and API capacity independent | Rendering and database demand scale together | Single app cannot tune independently |

The extra HTTP hop and release compatibility testing are justified by privacy, first-party Admin ownership and commerce correctness. There is no Phase 01 evidence that individual commerce modules require microservices. Revisit application separation only with measured operational costs or materially different delivery needs, not to avoid writing contracts.

## Monorepo choice and conceptual ownership

Use pnpm workspaces, one reviewed lockfile and pinned package-manager version. Do not add Nx or Turborepo initially: workspace filtering and parallel CI jobs are sufficient until measured build cost justifies a task cache. Remote build caching later requires secret isolation and trust controls. Workspace access is convenience, not permission to import everything.

The following is a future logical layout only; **these directories are not created in Phase 02**.

| Conceptual location | Owner / allowed dependencies | Prohibited use |
| --- | --- | --- |
| apps/storefront | Storefront team; generated API client, public presentation utilities | Database, backend module, staff session or repository imports |
| apps/admin | Operations UI team; generated Admin client, approved presentation utilities | Database access, permission enforcement only in UI |
| apps/api | Backend team; module application interfaces, workflow composition, adapters | Page-based business modules or second commerce model |
| apps/api/modules/{domain} | Named domain owner; domain, application, infrastructure adapters | Another module's tables/repositories/internal entities |
| apps/api/workflows | Cross-domain transaction orchestration | Owning duplicate price/stock/payment invariants |
| packages/api-contracts | Backend contract owner with both consumers reviewing changes | ORM entities, secrets, framework decorators or server code |
| packages/api-client | Generated transport types + thin fetch client, released per contract version | Runtime dependency on currently deployed API source |
| packages/tooling | Shared lint/type/build rules | Domain logic |
| packages/presentation | Only proven shared formatting/accessibility utilities; future approved tokens | Premature shared Design System, coupled Storefront/Admin layouts |

Keep database/migration code backend-private rather than creating a globally importable database package. Keep domain logic within modules initially; no universal domain/auth/validation package that all apps can execute. UI can mirror validation for feedback but the backend remains authoritative. Reuse React skills, not entire operational/public page structures.

CI validates package import allowlists, cycles and affected consumers. Changes to shared contracts run consumer checks even if only the API was edited. Frontends depend on released contract artifacts at build time; compatible API deployment never requires rebuilding both frontends simultaneously. Expand API/schema first, deploy consumers next, remove old contracts only after the documented deprecation window and observed consumer retirement.

## Storefront server rendering across the API boundary

```mermaid
sequenceDiagram
    participant B as Browser or crawler
    participant N as Next.js Storefront server
    participant A as Backend API
    participant W as Domain / Application layer
    participant D as PostgreSQL primary
    B->>N: Initial page request
    N->>A: Bounded aggregate REST read
    A->>W: Validate route/scope and compose public read
    W->>D: Authoritative read snapshot
    D-->>W: Current owned facts
    W-->>A: Coherent presentation result
    A-->>N: Status / canonical / DTO
    N-->>B: Rendered HTML + metadata + limited interaction data
```

**Storefront must never directly access PostgreSQL**, including from server components, server actions, route handlers or background rendering. Only the backend/worker accesses persistence through owner application/domain interfaces and adapters. The Next server calls an allowlisted Backend API using bounded aggregate endpoints; internal hosting/network proximity reduces latency without moving commerce rules into Next solely to remove a hop.

SEO-critical initial status, content, offers, metadata and structured data arrive through server fetching and HTML rendering. They must not depend on a browser hydration → catalog request → per-card offer request waterfall. Client components receive only serializable fields and API actions required for interaction, with no internal entities, secrets, staff data or unused aggregate details. Later filter/cart actions call the same versioned backend contracts. See [API read contracts](api-contracts.md) and [rendering/freshness](storefront-seo-architecture.md).

Separately deployed Admin also uses the API exclusively. Its same-origin ingress maps browser requests to the independent backend; cookie/CSRF/CORS/Origin/session/RBAC details are mandatory Phase 03 contracts in the [Admin security matrix](security-architecture.md#admin-browser-to-api-contract-phase-03-prerequisite).

## Language and runtime

Choose TypeScript on Node.js 24 LTS for server processes and build tooling; browser JavaScript is compiled from TypeScript. Compared with C#/.NET or Java, this shares contract/presentation expertise and simplifies one-repository maintenance. Those alternatives have mature transactions and operations, but no evidence of an existing .NET/JVM team or library requirement offsets a second ecosystem. Python is valuable for discovery utilities; it is not selected for the production API. Bun/Deno do not justify changing runtime compatibility/support assumptions for this project.

TypeScript improves static safety but does not validate network values or make monetary arithmetic exact. Explicit schemas, SQL constraints and domain tests remain mandatory. Run CPU-heavy image work outside request handlers; bound concurrency and database connections. Persian text and Iranian providers require tested Unicode and HTTP adapters, not a particular runtime nationality. Hiring availability and local hosting performance are unknown and need validation, not popularity claims. Version/support evidence is in [technology research](technology-research.md).
