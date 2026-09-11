# Target architecture

Phase 02 baseline: **first-party TypeScript/Node modular monolith with independent Next.js Storefront, React/Vite Admin and Nest/Fastify API applications in a pnpm monorepo**. API and worker share one backend artifact and PostgreSQL transactional boundary. Search is a PostgreSQL projection; no distributed cache or dedicated search cluster at MVP. Media originals/derivatives use S3-compatible storage/CDN. REST/OpenAPI contracts isolate consumers. [Selected stack](technology-stack.md) is authoritative for version families; [ADRs](../decisions/README.md) record trade-offs.

The subsequent architectural review approves this core direction and requests contract hardening; it does not approve unresolved business rules, exact dependency pins or the observed legacy implementation. Missing designs, business answers and procurement requirements remain in the [impact register](open-question-impact.md). No application source, schema, migration or deployment configuration is introduced. Exact versions require the [Phase 04 compatibility gate](technology-stack.md#mandatory-phase-04-compatibility-matrix) before feature development.

```mermaid
flowchart TD
    public["Next Storefront: HTML / metadata / small client islands"] --> contract["Versioned REST / OpenAPI boundary"]
    admin["React Admin: private operational workflows"] --> contract
    contract --> guards["Validation + sessions + resource capabilities"]
    guards --> app["Application workflows / Unit of Work"]
    app --> modules["Domain owners: Catalog, Pricing, Inventory, Orders, Payments, etc."]
    modules --> ports["Owned repositories / provider ports"]
    ports --> pg[("PostgreSQL primary")]
    app --> projection["Ordinary synchronous Search / SEO participants"]
    projection --> pg
    app --> outbox["Business state + OutboxEvent + Audit: one transaction"]
    outbox --> pg
    pg --> relay["Outbox relay: committed events only"]
    relay --> queue["pg-boss: durable execution queue"]
    queue --> worker["Same backend artifact: idempotent worker role"]
    worker --> providers["Payment verification / SMS / email / analytics adapters"]
    worker --> media["Private media validation and variants"]
    media --> storage["S3-compatible storage"]
    storage --> cdn["Immutable asset CDN"]
    cdn --> public
```

## Boundaries and flows

Storefront flow: Browser → Next.js server → Backend API → Domain/Application layer → PostgreSQL primary read snapshot → API DTO → server HTML, metadata and JSON-LD. Storefront has no direct DB access and no replicated commerce rules. SEO-critical initial rendering does not wait for browser-side request waterfalls; client components receive only necessary interaction data/actions. Search supplies candidate IDs/ranking, and owner-controlled commerce reads hydrate current customer-facing facts in the same snapshot. Discovery lag, where explicitly bounded, cannot become stale price/stock authority. Checkout revalidates independently. Missing pages/redirects resolve before streaming. Static/media assets cache by version; mutable commerce output does not. [Storefront and SEO](storefront-seo-architecture.md), [Search read contract](search-cache-jobs.md#discovery-freshness-and-commerce-correctness).

Admin flow: independent host → staff realm authentication → capability-aware interface → server-enforced command → owner validation → local transaction with audit/outbox → operation result/revision. Price/stock/order/role changes are explicit operations, not generic status/column edits. Bulk work has bounded per-item authorization, progress and recovery. First-party Admin does not duplicate the backend business model. [Security](security-architecture.md), [API contracts](api-contracts.md).

Media flow: Admin requests scoped upload intent → private quarantine bytes → server pins/version-checks source → bounded worker validates/re-encodes → metadata ready → authorized Catalog relation → CDN derivative → Storefront with dimensions/srcset. Objects and SQL cannot share a transaction; durable intents and lifecycle states make incomplete work recoverable. [Media architecture](media-architecture.md).

Purchase flow: backend quote with explicit units/current rules → customer acceptance → idempotent local pending Order/reservation/payment intent → external provider initiation → trusted verification → guarded local financial/order/inventory effects → asynchronous notifications/analytics. Duplicate/late/unknown results enter the same reconciliation workflow; browser redirect cannot mark paid. [Commerce data](commerce-data-architecture.md).

## Dependency and data rules

Controllers/jobs call application interfaces. A composition layer may coordinate multiple domain participants on one transaction/connection; no module imports another module's repository. Owner-exported bounded query views allow read composition, not arbitrary cross-domain table access. Domain code has no UI, HTTP, Nest, SQL or provider implementation dependency. Module imports form a DAG; asynchronous causation is not an import cycle. See the [module ownership table](domain-architecture.md).

PostgreSQL is the commerce ledger. Search/cache/analytics cannot overwrite authoritative facts. Object storage is the binary source; DB retains metadata and integrity references. Every mutation requiring durable asynchronous follow-up inserts its OutboxEvent in the same PostgreSQL transaction/connection, with required Audit. After commit, the outbox relay enqueues to pg-boss; duplicate-safe consumers record durable outcomes. A queue send outside the transaction cannot be the only work record. pg-boss is not an outbox substitute without formally proven atomic persistence and a new reviewed decision. No separate broker or event-sourced core is required. [Full outbox contract](search-cache-jobs.md#background-jobs-and-outbox).

Runtime topology is vendor-portable containers with separate public/Admin origins, private database/storage controls, backend worker role, safe observability export and backup failure domain. The database initially owns write serialization; frontends/API/workers can scale independently within connection and provider budgets. Exact host capacity/failover/SLO/retention are deployment gates, not guessed values. [Deployment](deployment-architecture.md).

## Implementation readiness

This architecture fixes the platform direction without freezing unresolved business rules. Phase 03 may design detailed entities, constraints, API/state contracts and migrations as documents. It must resolve or explicitly gate seller scope, stock source/lot/location semantics, money/tax/rounding, reservation/refund/guest/shipping policy and legacy identity/URL mapping. It may not install/scaffold/implement merely because the stack is selected. [Phase 03 input](phase-03-input.md) and [fitness rules](fitness-rules.md) define the next work.
