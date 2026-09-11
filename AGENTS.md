# Daromarket agent instructions

## Project Quality

This is a production-grade commerce platform, not a prototype. Inspect existing files and approved decisions before changing anything. Preserve useful content and existing behavior; prefer small, reviewable changes. This repository concerns Daromarket commerce, not a clinic or therapy booking platform.

## Current phase

Read and update [project status](docs/project-status.md) as phases advance. Phase 02 authorizes architecture and technology selection only. The next phase is detailed domain/database/API design. Until a later task explicitly authorizes implementation, do not install application packages, initialize manifests, create application directories, scaffold apps, implement UI/APIs/authentication, create schemas/migrations or mock commerce logic. Preserve Phase 01 evidence; do not repeat crawling without a specific justified question.

## First-party ownership

Daromarket owns its backend, business logic, commerce data, APIs, and Admin/Backoffice. Do not introduce an off-the-shelf commerce/CMS platform as the system of record or authoritative administration platform.

This excludes Shopify, WooCommerce, Magento, Adobe Commerce, Medusa, Saleor, Strapi, Directus, Payload CMS, Sanity, Contentful, and comparable products in that role. See the [approved ownership constraint](docs/decisions/0001-first-party-ownership.md).

## Design

Approved design references are the visual source of truth. Do not casually redesign approved UI. Follow the [source-of-truth policy](docs/design/source-of-truth.md), maintain the [manifest](docs/design/design-manifest.md) and [coverage](docs/design/coverage.md), and preserve original design bytes and filename traceability. Never fabricate missing design sources or claim unverified approval. Keep Admin design coverage separate from Storefront coverage.

## Architecture

Follow the [Phase 02 baseline](docs/architecture/technology-stack.md), [ADRs](docs/decisions/README.md), and [fitness rules](docs/architecture/fitness-rules.md). The subsequent architectural review approved the core and required documentation/contract hardening. Preserve these choices; unresolved business rules, final designs and exact version pins are not thereby approved. Reopen consequential choices only with new contradictory evidence and an updated ADR.

- Use independently deployable Storefront, Admin and API in a pnpm monorepo. API/worker share one modular backend artifact; no speculative microservices.
- Storefront and Admin call versioned REST/OpenAPI contracts, never database/domain internals. Keep module ownership and acyclic imports; coordinate atomic work through owner application interfaces on one transaction.
- PostgreSQL owns commerce truth; Search/cache/analytics are projections. Price/stock/publication are distinct. Exact monetary units/rounding and stock/seller scope must be confirmed before dependent schema freeze.
- Calculate prices on the backend; preserve Order snapshots; inventory mutations require atomic explicit operations. Payment returns require trusted server verification, idempotency and reconciliation.
- Use PostgreSQL Persian search and jobs/outbox at MVP; no Redis or separate search cluster without evidence. Cache immutable assets only across requests; mutable offers/UI/metadata/JSON-LD share one current response snapshot.
- Every mutation requiring durable asynchronous follow-up inserts OutboxEvent on the same PostgreSQL transaction/connection. After commit, outbox relay → pg-boss → idempotent consumer; queue send alone is not the outbox. Preserve unfinished deliveries and replay-safe deduplication.
- Search owns a versioned Persian retrieval projection and candidate IDs; authoritative commerce reads supply displayed facts and commercial filters/counts. Any async discovery requires an explicit lag budget/breach contract; it never authorizes stale price or purchasable inventory.
- Separate staff/customer session realms. Enforce capabilities/resource ownership server-side and append redacted audit with important Admin changes.
- Store media bytes in S3-compatible storage, metadata in PostgreSQL; quarantine/validate uploads before publication. UTC instants and explicit Jalali boundaries are mandatory.
- Phase 03 must freeze the Admin cookie/session/CSRF/CORS/Origin/revocation/RBAC/audit contract and media partial-failure/deletion/reassignment guards before dependent implementation. Unanswered rules require a question, safe abstraction and deadline; nullable/deferred designs need explicit justification.
- Phase 02 selects supported version families. Keep TypeScript 6.x until the documented 7.1+ API/ecosystem/no-regression gate passes. Phase 04 Bootstrap must execute the [compatibility matrix](docs/architecture/technology-stack.md#mandatory-phase-04-compatibility-matrix) and commit accepted exact pins in the lockfile before feature work; never silently use latest. Use reviewed migrations, never automatic destructive schema sync.

Approved final designs remain unavailable: architecture may proceed, but final Design System and pixel-level implementation must wait. Follow the [open-question gates](docs/architecture/open-question-impact.md) and [Phase 03 input](docs/architecture/phase-03-input.md); never silently answer business Unknowns.

## Domains

Future architecture must explicitly consider:

- Catalog
- Product
- SKU/Variant
- Category
- Brand
- Search
- Pricing
- Inventory
- Promotion
- Cart
- Checkout
- Order
- Payment
- Customer
- Authentication
- Content
- Admin
- Analytics

## SEO

SEO is an architectural requirement. Existing valuable URLs must not be changed casually. Document observed URL behavior and migration requirements before proposing changes.

## Performance

Core Web Vitals and application performance are first-class requirements. Define and validate measurable requirements during the appropriate phase.

## Security

Consider authentication, authorization, RBAC, input validation, rate limiting, and auditability throughout implementation. Keep Admin privileges separate from customer flows and enforce least privilege. Never commit credentials or log sensitive authentication, personal, or payment data. Use local secret configuration; do not invent stack-specific environment variables before technology selection. Do not implement real payment capture without explicit authorization.

## No Mock Production Architecture

Mock data may eventually exist only in controlled development/test fixtures. Production behavior must not depend on fake product arrays or fake APIs. Do not create mock commerce implementation during repository preparation.

## Change discipline

Before consequential architectural changes, check existing project decisions, document the reason, and document trade-offs. Preserve source assets, avoid destructive data changes, and do not configure remotes without authorization.

Distinguish Confirmed, Observed, Inferred, and Unknown information. Use approved decisions, approved final visual designs, documented business requirements, observed existing-site behavior, then explicit assumptions as the source hierarchy.

After changes, report files modified, relevant verification, assumptions, and risks. Run checks appropriate to the change; documentation-only work does not require installing an application toolchain. Keep documentation links valid and project status current.
