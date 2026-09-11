# Phase 03 input and readiness

**Readiness: PASS to begin Phase 03 — Detailed Domain Model, Database Schema & API Contracts.** The Phase 02 core passed architectural review; its outbox, search, rendering, Admin, media and version contracts are hardened. These are actionable design inputs, not a claim that Phase 03 schemas/APIs are already complete. This is not permission to guess gated business rules, install applications, deploy or capture payment. Detailed dependent model approval remains subject to the [23-question impact register](open-question-impact.md). Final designs remain a UI implementation blocker, not a logical architecture blocker.

## Required inputs

Read [target architecture](target-architecture.md), [stack/research](technology-stack.md), [ADRs](../decisions/README.md), [domain ownership](domain-architecture.md), [commerce data](commerce-data-architecture.md), [API](api-contracts.md), [security](security-architecture.md), [SEO](storefront-seo-architecture.md), [media](media-architecture.md), [deployment](deployment-architecture.md), and the unchanged Phase 01 requirement/evidence registers. Obtain answers from the proposed owners before each dependent freeze gate; record answer source/date/status rather than overwrite Unknown with an undocumented default.

## Phase 03 deliverables

| Deliverable | Required detail / acceptance |
| --- | --- |
| Entity and aggregate dictionary | Owner, identity, lifecycle, fields/type/units/nullability, mutable versus immutable facts, provenance/legacy IDs and PII classification |
| Relationships and logical ER model | Cardinality, foreign keys, ownership, deletion/archive behavior, product versus SKU, category tree/memberships and primary breadcrumb; seller/location/lot scope only after answers |
| Detailed database design | Keys/uniqueness/check/exclusion constraints, exact money scale/range, time types, valid state combinations and module ownership; no auto-generated fake schema from current HTML |
| Index/query plan | Product/public route lookup, facets/sort/pagination/search, SKU stock/reservations, customer orders, provider references, idempotency, audit/outbox/job age; explain query shape and write/storage trade-offs |
| State-machine specifications | Catalog publication, upload readiness, cart/checkout attempt, Order/payment/fulfillment, PaymentAttempt/Verification, Reservation, approved refunds/returns; transition actor, preconditions, atomic effects, reason and failure recovery |
| Invariant and transaction catalog | Money conservation, no last-unit double allocation, option uniqueness, callback dedupe, accepted quote versions, snapshot immutability, audit/outbox atomicity; exact locking/isolation/retry semantics |
| API inventory and OpenAPI design | Public/customer/Admin boundaries, aggregate read DTOs, request/response schemas, field scopes, status/problem codes, pagination/filter/sort, revisions/idempotency, async operation resources and old/new compatibility |
| Validation contracts | JSON Schema plus domain rules; Persian/digit normalization, phone/contact proof, exact monetary/date parsing, upload limits; reflect confirmed guest/shipping/tax rules rather than form affordances |
| Security model | Full Admin session/cookie/SameSite/Secure/HttpOnly/CSRF/CORS/Origin/rotation/logout/revocation/RBAC/audit-correlation matrix, session/challenge expiry, permission/delegation and field/record ownership; mandatory before API freeze, never deferred to UI |
| Projection and media contracts | Explicit Search Projection and Persian corpus, candidate-ID → authoritative commerce read path, synchronous ordinary updates plus controlled bounds for any async discovery, rebuild watermark/revision guards; SQL metadata versus object binaries, immutable manifests and upload/DB/processing/replacement/deletion/orphan/reassignment failure recovery |
| Outbox and consumer contracts | Event/envelope ownership, identifiers/type/version/payload/time/correlation, mutation+OutboxEvent same transaction, required-destination delivery states, relay → pg-boss, local effect+receipt atomicity, retry/ordering/dead letters, replay-safe retention and reconciliation |
| Migration strategy design | Source export assessment, identity/slug mapping, schema migration order, non-destructive backfill validation, checksums, quarantine and reconciliation, cutover/rollback or roll-forward approach; no final redirect map without SEO evidence |
| Seed/test-data strategy | Only controlled local/test fixtures with explicit environment guard, deterministic IDs and edge-case coverage; no fake product arrays in production, no production customer PII or live provider credentials |
| Verification plan and traceability | Map every requirement/invariant to design artifact, owner, failure/race/API/browser test and unresolved gate; distinguish contract approval from implemented checks |

The next phase should produce reviewed design artifacts and executable contracts only if that phase's explicit task authorizes them. This Phase 02 request does not authorize manifests, scaffolds, schema/migrations or application code. Do not infer implementation permission from the words “implementation-ready.”

## Mandatory Phase 03 model coverage

Every concept below needs an owner, identity, relationships, lifecycle/invariants, required API operations, data classification and failure/acceptance cases in the design. Grouping does not permit omission. These are logical design obligations, not new tables, model renames or business-approved cardinalities. Existing architectural names such as CartLine/AuditEvent may map to the requested CartItem/AuditLog concepts; record the mapping rather than create duplicate models.

| Required concepts | Minimum design contract |
| --- | --- |
| Product; SKU/Variant | Explicit descriptive-product versus sellable-SKU separation, option/identifier/legacy mapping and publication versus saleability; identity scope gated by Q-CAT-01 and seller evidence |
| Category hierarchy; Brand | Tree cycle prevention, parent/membership/path behavior, brand associations and archive impacts; hierarchy changes preserve SEO identity |
| Attribute definitions/values; product attributes; variant attributes | Types/units/allowed values, informative versus variant-defining assignments, uniqueness/change rules and searchable-field selection |
| Media | Metadata/intent/source/derivative/reference lifecycle; PostgreSQL versus binary ownership; all partial failures and variant-media reassignment in the Media contract |
| Pricing; price history/effective periods | Exact unit/scale/range, immutable history, overlapping-period rules, inclusive start/exclusive end and quote evaluation; finance/tax/rounding decisions remain Q-PRI-01 |
| Inventory; inventory movements | Allocation authority, account granularity, append movement/reconciliation, reservation transitions and last-unit races; location/lot/expiry/source scope gated |
| Promotions boundaries | Eligibility/effects and hold/redemption ownership separate from price history; stacking/limits only after Q-PRI-02 |
| Customer; Address | Identity/profile separation, ownership, validation/provenance, address snapshot/retention; required guest/delivery fields remain gated |
| Cart; CartItem | Owner/anonymous context, stable SKU intent, quantity/revision/merge and recomputed quotes; no reserve-on-add or authoritative saved totals |
| Order; OrderItem snapshots; order state machine | Immutable accepted product/options/money/address facts, history, allowed actor/precondition/atomic effects and failure recovery for every transition; fulfillment/payment dimensions separate |
| Payment; PaymentAttempt; payment idempotency | Stable provider-neutral attempt/evidence, scoped key+digest/unique receipt, verified transitions, duplicate/late/unknown callbacks and reconciliation; no guessed refund behavior |
| Admin identity; Role; Permission | Staff realm/session model, capability/resource/field/delegation matrix and grant revision/revocation; full browser security contract before API acceptance |
| AuditLog | Append-oriented redacted actor/action/resource/time/cause history, same-transaction required audit, reader/export privileges and separately approved retention |
| SEO metadata; Redirect/slug history | Stable route identities, uniqueness, redirect-loop prevention, publication/index eligibility and history; no final migration target without URL evidence |
| OutboxEvent | Publisher-owned immutable event meaning, same-transaction append, relay/pg-boss delivery states, consumer receipts, retry/dead-letter/replay/retention and failure-boundary proof plan |
| Search Projection | Explicit normalized fields/source revisions/generation, Persian equivalence and collision corpus, candidates hydrated from authoritative commerce data before commercial filters/counts/pagination |
| Timestamps/calendar semantics | UTC instants, offset/zone rules, occurrence versus commit order, explicit Jalali input/display, date-only precision and common evaluation instant for effective periods |

## Unknown requirement discipline

For every unresolved requirement, reference its explicit open-question ID, source/status, responsible owner, affected field/invariant/API and **decision deadline** from the [impact register](open-question-impact.md). Use a safe bounded abstraction where independent design can proceed. Nullable/deferred design is allowed only with a written reason, valid meaning of absence, fail-closed/read behavior and a safe later transition/backfill plan; it must not conceal a required financial, inventory or authorization invariant.

Do not invent seller/warehouse/lot structures, generic polymorphic models or speculative features to avoid a question. Do not replace missing rules with nullable-everything, unconstrained JSON or fake default money/stock. If an answer changes key scope/state transitions, keep that part visibly unfrozen until answered or explicitly removed from scope by the owner. Deadlines do not expire into assumed approval. Phase 03 can complete independent design while reporting the exact dependent gates still open.

## Contract acceptance cases required in Phase 03

- Outbox: rollback of mutation/event together; crash after commit before enqueue; duplicate relay/consumer; effect committed before acknowledgment; unknown/poison event; retained unfinished delivery and safe cleanup/replay.
- Search: Persian positive/negative equivalences including Unicode/diacritics/ZWNJ/digits/Latin case; source revision/tombstone/rebuild; candidate hydration and authoritative price/stock/facets; for every asynchronous path, numeric discovery-lag bound, measurement, alert owner and breach fallback. No unchecked eventual-consistency promise.
- Storefront: Browser → Next server → API → Domain/Application → PostgreSQL, one initial SSR DTO, no direct DB access or SEO-critical client waterfall, minimal client interaction payload, correct unavailable/status behavior.
- Admin: cookie scope/SameSite and session audience, CSRF/Origin/CORS rejection, rotation/logout/revocation and direct API RBAC/ownership bypass attempts, with audit correlation.
- Media: upload succeeds/DB fails, DB succeeds/processing fails, derivatives precede failed manifest commit, replacement/deletion/attachment races, orphan sweep and atomic variant-media reassignment.

## Mandatory Phase 04 Bootstrap handoff

Phase 03 must carry forward the [exact-version compatibility matrix](technology-stack.md#mandatory-phase-04-compatibility-matrix) as a blocking Phase 04 entry-to-feature gate. An explicitly authorized Bootstrap spike proposes exact versions, proves install, TypeScript compilation, Next and Admin production builds, Nest/Fastify startup, OpenAPI generation, Ajv integration, PostgreSQL connection, Kysely migration execution, pg-boss startup, OpenTelemetry initialization and lint/test-tool compatibility, then commits the accepted lockfile and reproduces a frozen install. Resolve any incompatibility before feature work. No silent `latest`; retain TypeScript 6.x until the documented 7.1+ API/ecosystem/no-regression gate passes. These are future executed checks, not successes claimed by documentation review.

## Decisions not to reopen without new evidence

First-party platform/Admin ownership; modular monolith with three deployable apps and worker role; pnpm monorepo and generated independent contracts; selected TypeScript/Node/Next/React/Nest/PostgreSQL/Kysely baseline; REST/OpenAPI rather than GraphQL/RPC; owner-controlled SQL and local transaction coordination; PostgreSQL Persian search/no Redis at MVP; immutable media storage pipeline; separate staff/customer session realms and server capabilities; outbox/idempotent jobs and verified payment outcomes; UTC instants with explicit calendar conversion; consistent UI/structured-data snapshot and URL preservation policy.

Updating a security patch within the supported family is ordinary maintenance; changing a consequential technology, adding an external source of truth, weakening a fitness rule or introducing distribution requires an evidence-backed ADR. New requirements can change priorities/fields through documented review; a missing answer is not evidence that the capability is unnecessary.

## Freeze and exit gates

Begin independent modeling now. Do not call the detailed schema/API complete until Q-COM-02, Q-CAT-01/02, Q-INV-01/02, Q-PRI-01, Q-CUS-01 and relevant shipping/payment/staff/content answers have resolved their dependent contracts or the owner has explicitly removed those capabilities from scope. Provider-specific integration may remain abstracted until its later integration deadline, with truthful pending status. Record approved recovery/retention and migration access before claiming production deployment/migration readiness.

Phase 03 should finish with a requirements-to-model/API trace, no unresolved structural ambiguity silently embedded in keys/states, and precise implementation acceptance tests. A partial artifact may be useful but must retain its freeze gates visibly.
