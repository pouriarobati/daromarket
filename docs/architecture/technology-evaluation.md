# Technology evaluation

Phase 02 final recommendations, 2026-09-11. Previous state: documentation-only project with first-party ownership approved, no technology selected. Evidence: [functional](../requirements/functional-requirements.md), [non-functional](../requirements/non-functional-requirements.md), [Admin](../requirements/admin-requirements.md), [discovery](../discovery/README.md), [SEO](../seo/current-state.md), and [verified technology lifecycle register](technology-research.md). Public observations do not approve private business rules.

Decision priority is **Correctness → UX → SEO → Maintainability → Performance → Security → Scalability → Development speed → Cost**. Security/ownership are mandatory acceptance constraints, not something a lower priority allows sacrificing. UX means response clarity, operational reliability and low-friction interaction here; no supplied designs exist. No traffic, hiring rate, cost or benchmark numbers are invented.

## Qualitative comparison method

Ratings: **F** favorable for the evidenced need; **A** acceptable with explicit engineering/operations work; **R** material disadvantage for this context; **U** unknown and requires verification; **N** no material differentiation for this category. These are qualitative judgments, not measurements, scores to sum or universal rankings. All options still require secure implementation.

The compact columns below use fixed ordering to avoid an unreadably wide table:

- **Product/engineering:** Correctness / SEO / Maintainability / Performance / Security / Scalability.
- **Delivery/operations:** Developer Experience / Operational Complexity / Iranian Infrastructure Compatibility / Cost / Lock-in. F in complexity/cost/lock-in means lower burden, not a positive price claim. Iran U is retained because local host/provider validation has not happened; container portability is potential compatibility, not verified availability.

| Category / credible option | Product/engineering ratings | Delivery/operations ratings | Contextual explanation |
| --- | --- | --- | --- |
| Runtime: TypeScript / Node LTS | A / F / F / A / A / A | F / F / U / A / F | Shared client/server contract language; types still need runtime validation; CPU work separated |
| Runtime: C# / .NET 10 LTS | F / A / A / F / A / F | A / A / U / A / F | Strong backend/runtime maturity; adds second application ecosystem without established team advantage |
| Runtime: Bun/Deno primary | A / A / A / A / A / A | A / R / U / A / A | Different compatibility/support assumptions offer no evidenced purchase-correctness gain |
| Storefront: Next.js SSR | F / F / A / F / A / F | F / A / U / A / A | Metadata/server components and bounded client JS; requires cache/security discipline |
| Storefront: React Router SSR framework | F / F / F / A / A / F | A / A / U / A / F | Serious SSR alternative with explicit loaders; more image/metadata conventions owned locally |
| Storefront: client-only React SPA | A / R / A / A / A / F | F / F / U / F / F | Low hosting burden but fails server-rendered crawlable commerce requirement |
| Admin: React/Vite client app | F / N / F / F / A / F | F / F / U / F / F | Private workflows need forms/tables and API correctness, no SSR process |
| Admin: separate Next app | F / N / A / A / A / F | F / A / U / A / A | Shares framework conventions but adds unnecessary server/cache surface |
| Backend: Nest + Fastify | F / N / F / A / A / A | F / A / U / A / A | Explicit modules/guards/DI improve many-domain consistency; framework overhead accepted |
| Backend: Fastify directly | F / N / A / F / A / A | A / F / U / A / F | Lean and capable; team must establish/enforce module, policy, transaction and testing conventions itself |
| DB: PostgreSQL | F / N / F / F / F / A | F / A / U / A / F | Local transactions, constraints and diverse indexes fit SKU/order/inventory invariants |
| DB: MySQL | F / N / F / F / F / A | A / A / U / A / F | Credible relational option, no project-specific gain over selected PostgreSQL facilities |
| DB: document-first MongoDB | A / N / R / A / A / F | A / A / U / A / A | Flexible documents do not offset more relationship/constraint discipline for commerce |
| SQL access: Kysely + reviewed migrations | F / N / F / F / A / A | A / F / U / F / F | Explicit typed query shape/raw SQL, no automatic graph load; needs SQL competence |
| SQL access: Prisma | F / N / A / A / A / A | F / A / U / A / A | Productive model generation, extra schema/query abstraction to manage complex filters and locking |
| SQL access: Drizzle | F / N / F / F / A / A | F / A / U / F / F | Credible SQL-oriented ORM; no required advantage over chosen simpler query-builder ownership |
| SQL access: raw pg only | A / N / A / F / A / A | A / F / U / F / F | Transparent SQL but more hand-maintained query typing and mapping |
| API: REST + OpenAPI/generated clients | F / F / F / F / A / F | F / A / U / F / F | Explicit read shapes, HTTP semantics and compatible independent deployment |
| API: GraphQL | A / A / A / A / A / F | F / R / U / A / A | Arbitrary composition introduces field authorization, query budget and cache governance |
| API: tRPC/shared server types | A / A / A / F / A / A | F / F / U / F / A | Convenient same-language flow; stronger repository/runtime contract coupling |
| Search: PostgreSQL normalized/trigram | F / A / F / A / A / A | F / F / U / F / F | Mandatory Persian equivalence and bounded filters without extra cluster |
| Search: Meilisearch/Typesense | A / A / A / F / A / F | F / A / U / A / A | Advanced typo/autocomplete may help later; relevance and stale facets require validation |
| Search: OpenSearch | A / A / A / F / A / F | A / R / U / R / A | Rich analysis controls, disproportionate operations for current observed corpus |
| Cache: request-local + static/media HTTP cache | F / F / F / A / F / A | F / F / U / A / F | Coherent offers and no distributed invalidation; more origin work |
| Cache: mutable Next ISR/CDN | A / A / A / F / A / F | A / A / U / F / A | Faster repeated pages, introduces UI/schema/version and replica coordination risk |
| Cache: Redis from launch | A / N / A / F / A / F | F / R / U / R / A | Distributed counters/cache possible; current state fits PostgreSQL/request-local design |
| Media: S3-compatible + CDN | F / F / F / F / A / F | A / A / U / A / F | Replica-independent originals/derivatives; compatibility/egress needs provider tests |
| Media: application local disk | A / A / A / A / A / R | F / A / U / F / F | Simple start, complicates replica consistency, durability and redeploys |
| Media: large binaries in commerce DB | F / N / A / R / A / A | F / R / U / R / F | Transactional association but enlarges backups and media query/delivery burden |
| Jobs: pg-boss + outbox | F / N / F / A / A / A | F / F / U / F / F | Durable work on existing DB; explicit migration/capacity and replay discipline |
| Jobs: BullMQ + Redis | F / N / F / F / A / F | F / A / U / A / A | Good queue tooling; requires another durable system solely for jobs |
| Jobs: cron/custom queue | A / N / R / A / A / A | A / F / U / F / F | Scheduling alone cannot close commit/delivery failure window; custom leases/retries cost ownership |
| Auth: first-party opaque sessions / separate realms | F / N / A / A / F / A | A / F / U / A / F | Strong revocation and explicit Admin separation; Daromarket owns security implementation |
| Auth: hosted identity provider | F / N / F / F / F / F | F / A / U / A / R | Can reduce security plumbing; availability, Iranian SMS/account terms and provider coupling unconfirmed |
| Auth: browser JWT/localStorage only | R / N / A / F / R / F | F / F / U / F / A | Does not meet revocation/least-privilege requirements; rejected |
| Observability: OTel stable signals + JSON logs | F / N / F / A / A / F | A / A / U / A / F | Portable diagnostics, explicit privacy/maturity gates; sink still needs procurement |
| Observability: proprietary-only APM | F / N / A / A / A / F | F / F / U / A / R | Faster vendor setup, data-route/host dependence without confirmed access |
| Deployment: Linux OCI containers / regional host | F / F / F / F / A / F | A / A / U / A / F | Portable artifacts, private networks, DB/storage independence; requires real operations ownership |
| Deployment: Vercel-mandatory/serverless coupling | A / F / A / F / A / F | F / F / U / A / R | Convenient frontend hosting, unnecessary vendor/network/connection assumptions |
| Deployment: Kubernetes now | F / N / A / F / A / F | R / R / U / R / F | Flexible orchestration, no measured scale/team need for its complexity |

## Decisions, reasons and revisit conditions

| Category | Final recommendation / requirement trace | Main trade-off and revisit condition |
| --- | --- | --- |
| Runtime/language | TypeScript 6 compiler + Node 24 LTS; API-001, NFR-MAINT-001, NFR-I18N-001 | Compiler API compatibility outweighs native TS7 speed at current scale; revisit after compatible tooling/measurements. .NET 10 LTS is realistic if team/provider evidence changes |
| Storefront | Next 16 App Router / React 19.3; NFR-SEO-001, SEO-META/DATA-001, STO-001 | Server components, metadata and image integration reduce custom conventions versus Router SSR; accept patch/caching expertise. Revisit if portable delivery or measured JS/latency budgets fail |
| Admin | React/Vite/Router client app; ADMIN-DATA/ORDER/SEC/WORK requirements | Separate build conventions but no unnecessary SSR host; revisit for a concrete shared server-rendering need, not just framework uniformity |
| Backend | Nest 12 with Fastify 5, modular monolith; API-002, OPS-001, NFR-MAINT/INT | DI/guards/modules help enforce many ownership boundaries; no mandatory CQRS package/event sourcing. Revisit if framework obstructs tests/operations measurably |
| Database | PostgreSQL 18; CAT-VAR/TAX-001, INV-002, PAY-002 | Central DB operations/failure domain accepted to gain local atomicity; revisit topology from load/SLO evidence, not speculative scale |
| Database access | Kysely 0.29 + pg 8, reviewed migrations; DISC-001, NFR-INT-002 | More explicit mapping/type maintenance than Prisma; revisit if proven mapping cost exceeds SQL-control benefit |
| API/contracts | REST + OpenAPI 3.1/JSON Schema + generated clients/Ajv; API-001, ADMIN-SEC-001 | Contract generation/tests cost effort; avoids shared runtime coupling. Revisit GraphQL only with demonstrated client query requirements |
| Search | PostgreSQL normalized projection/trigrams at MVP; SEARCH-001/002/003 | Bounded relevance/typos, no native Persian semantics claim. Dedicated engine only after corpus/latency fails and SEARCH-004 scope approved |
| Cache | Request-local + immutable asset CDN only; PRICE-002, INV-001, SEO-DATA-001 | Higher origin load; no dynamic offer inconsistency. Revisit once measured capacity and approved atomic freshness policy justify shared caching |
| Object storage | S3-compatible private originals + CDN derivatives; ADMIN-MEDIA-001 | Cross-system upload/cleanup state required; revisit provider on reachability/durability/cost, not move binaries into commerce DB |
| Jobs | pg-boss + outbox, worker role; NOTIFY-001, PAY-002, ANALYTICS-001 | Queue shares database; revisit separate queue when measured contention/isolation requires it. Kafka lacks a justified event-stream requirement |
| Authentication | First-party server sessions, separate customer/staff realms; AUTH-002, ADMIN-SEC-001 | Own security engineering and recovery; revisit hosted/federated identity when access/SSO requirements justify provider coupling |
| Observability | Stable OTel server traces/metrics + JSON logs into private compatible sink; NFR-OBS-001 | Sink/vendor/retention need deployment due diligence; revisit backend tooling with regional availability and cost, preserve instrumentation contract |
| Deployment | OCI/Docker on regional Linux infrastructure; NFR-REC/AVAIL/SCALE | Operate patching, restore and release orchestration; provider remains unconfirmed. Revisit orchestration only from availability/workload/operations evidence |

## Repository and architecture alternatives

Choose three independent applications in a pnpm monorepo, with module-owned backend internals and generated contract boundaries. Multiple repositories isolate release history but add publishing and change coordination now; tightly coupling Storefront and backend shares SEO/runtime and domain deployment risk. Nx/Turborepo are deferred until build metrics justify them. Detailed criterion comparison and ownership are in [application boundaries](application-boundaries.md).

Choose modular monolith over microservices: checkout needs local order/inventory/payment-intent atomicity; Phase 01 demonstrates no independent domain throughput, team ownership or fault-isolation requirement that makes the monolith fail. Process-level worker isolation handles CPU/provider work without distributed domain transactions. Revisit extraction only with concrete metrics and migration costs; see [deployment scaling](deployment-architecture.md).

All off-the-shelf commerce/CMS cores are excluded by OWN-001 before evaluation; developer convenience cannot override ownership. No approval is inferred for future visuals, provider contracts, guest policy, canonical monetary units, seller count, or stock semantics. [Open-question impact](open-question-impact.md) distinguishes safe architectural abstraction from the detailed contracts that must wait.

Official alternative context: [.NET supported LTS](https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core), [React Router SSR/static/client rendering](https://reactrouter.com/start/framework/rendering). Ratings are project judgments informed by these capabilities; they are not vendor benchmarks or claims of local infrastructure compatibility.
