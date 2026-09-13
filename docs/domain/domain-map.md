# Phase 03 domain model and design decisions

Baseline: clean `30c0f33`, 2026-09-11. Read the [Phase 03 brief](../../references/external/phase-03-request.original.txt), [requirements](../requirements/README.md), all discovery/architecture documents and ADRs before designing. **Decision:** retain the first-party modular monolith and local PostgreSQL transaction boundary. These are detailed design documents, not services, ORM entities, migrations or deployed features.

## Evidence and acceptance

Confirmed = explicit owner-approved constraint; Observed = captured existing behavior; Inferred = evidence-backed interpretation; Assumption = unverified premise; Recommendation = proposed business/operational choice; Decision = an engineering choice made within approved architecture. A Decision cannot silently answer a business question. Unanswered questions remain Unknown and are classified in the [Phase 03 question register](../requirements/open-questions.md#phase-03-disposition).

**Post Phase-03.5 implementation-contract readiness: PASS** for repository bootstrap and the first product slice under [approved closure decisions](../requirements/phase-03-5-decision-closure.md). Single merchant, SKU identity, publication, IRR/base-price rounding and SKU/location inventory are defined. Tax/Checkout/payment/production-specific questions remain at their actual dependent gates. The [first vertical slice](../implementation/product-vertical-slice.md) carries those gates step by step. No existing ADR requires replacement: detailed design does not contradict 0002–0020.

## Ownership and dependency map

| Domain | Sole authority / important aggregates | Commands and exposed capabilities | Queries / dependencies / contract |
| --- | --- | --- | --- |
| Catalog / Product / SKU | Product content, SKU identity/options, product-category/media assignments | Create/edit product and SKU, publish/unpublish/archive, readiness | Catalog read views and identity validation; uses Category/Brand/Attributes/Media interfaces; [catalog](catalog.md) |
| Category | Category node and taxonomy structure revision | Create/edit/move/reorder/archive with URL impact | Tree/ancestor reads; no reverse Product import; [taxonomy](taxonomy.md) |
| Brand | Brand and its media/content reference | Create/edit/archive with reference impact | Brand read view; Media reference port; [taxonomy](taxonomy.md) |
| Attributes | Definition, allowed Value, optional presentation Group | Define value/type, retire definition/value, validate assignments | Typed reusable vocabulary; no Catalog writes; [attributes](attributes.md) |
| Pricing | SKU price timeline and immutable revisions | Set/correct/schedule price under finance policy | Resolve active price at instant; Catalog identity only; [pricing](pricing.md) |
| Inventory | Stock account, movements and allocation/reservation | Adjust, reserve, release, commit, reconcile | Available quantity/source freshness; Catalog identity and StockSource port; [inventory](inventory.md) |
| Promotion | Approved price effects and optional redemption limit | Evaluate effect; optional approve/hold/consume/release | Immutable pricing/customer facts; no Pricing back-import; [promotions](promotions.md) |
| Search | Derived normalized fields, generation and ranking | Project in publication transaction, rebuild/catch up | Candidate IDs only; authoritative owner views hydrate; [search contract](../contracts/search.md) |
| Cart | Cart and CartItem purchase intent | Add/set/remove SKU quantity, explicit gated ownership transfer | Repriced cart view; Catalog identity and supplied quote facts; [cart](cart.md) |
| Checkout | CheckoutAttempt, Quote, accepted request/outcome | Quote/submit/resume; coordinate owner interfaces | Composes Customer/Cart/Catalog/Pricing/Promotion/Inventory/Shipping/Tax/Order/Payment; [checkout](checkout.md) |
| Order | Order, immutable line/address/money snapshots, transition history | Create pending commitment, guarded transition | Authorized historical order view; immutable inputs; no Payment repository import; [order](order.md) |
| Payment | Payment, Attempt, verified evidence and reconciliation | Initiate/query/verify/reconcile, gated refund | Provider-neutral port; no Order repository import; coordinator applies order effect; [payment](payment.md) |
| Customer | Customer/Profile and AddressBook | Update own profile/address, close subject to retention | Own data and order references; Identity references; [customer](customer.md) |
| Identity | Realm-bound Principal/Credential/Challenge/Session | Authenticate, rotate, revoke, recover | Current principal/proof strength; notification intent port; [identity](identity.md) |
| Content | ContentItem, immutable revisions and review record | Draft/review/publish/retire | Public article/page and contextual links; Media/Catalog IDs; [content](content.md) |
| SEO | Route identity, path history, metadata and redirect | Reserve/change route, controlled metadata/redirect edit | Resolve status/canonical/indexability; receives owner publication facts; [SEO](seo.md) |
| Media | Asset/source/derivative manifest, upload/cleanup intents | Authorize/finalize/process/retire | Safe ready reference; storage/decoder ports; Catalog owns usage; [media](media.md) |
| Admin / Authorization | AdminUser, Role, Permission, assignments | Provision/disable staff, edit role/delegated assignments | Server capability/resource/field decision; Identity staff only; [permission catalog](../security/admin-permissions.md) |
| Audit | Append AuditLog with redacted diff and cause | Append in privileged transaction | Restricted history/export; no business writes; [audit](audit.md) |
| Notifications | DeliveryIntent and provider attempts | Deliver approved template, retry/reconcile | Consumes committed event references; [integrations](integrations.md) |
| Analytics integration | Redacted forwarding receipt | Forward approved event once logically | Receives authoritative outcome, never sets revenue/payment truth; [integrations](integrations.md) |
| Shipping / Tax / Returns | [Tax classification](tax.md) and approved policy inputs/results; Checkout/production scope gated | Quote delivery/tax, assess exception/return | Ports in Checkout/Order workflows; Q-FUL-01/02, Q-PRI-01; not speculative services |
| Outbox infrastructure | Immutable integration envelope, per-consumer delivery bookkeeping | Append on owner's connection, claim/ack/recover/clean | Publisher owns meaning, consumer owns effect; [event contract](../contracts/events.md) |

Dependencies are a DAG of application interfaces: transport → workflow → owners → adapters. Business causation may go both ways through a coordinator without cyclic imports. One Admin screen may compose many owners; it is never one giant aggregate. Cross-owner reads use exported, bounded views on one primary snapshot. Storefront/Browser never import database or domain internals.

## Engineering decisions in this phase

| ID | Decision / scope and rationale | Limits / trace |
| --- | --- | --- |
| D03-01 | UUIDv4 entity identity; snake_case SQL and camelCase HTTP; text+CHECK finite states; bigint optimistic versions | ADR 0007/0008/0018; no generated business IDs or enum feature expansion |
| D03-02 | Product and SKU are separate aggregate roots; option-set changes take a Product structural lock and affected SKU locks | CAT-VAR-001/ADMIN-VAR-001; product is not an inventory unit; globally unique stable SKU code; optional barcode/import semantics remain later scope |
| D03-03 | Category adjacency list with serialized structure revision; multiple ProductCategory memberships and explicit primary breadcrumb | CAT-TAX-001 observed multiple categories; no closure-table duplication until justified |
| D03-04 | Typed attribute assignments and controlled select values; narrative warnings remain content | CAT-ATTR-001; no generic entity/value engine or core business JSON blobs |
| D03-05 | Exact scaled integer amount in PostgreSQL NUMERIC(38,0), explicit immutable MoneyUnit reference, decimal-string API | PRICE-001/NFR-INT-002; precision ceiling is technical; canonical IRR/rial/scale0; consumer-price-v1 ROUND_HALF_UP to10 IRR; tax/accounting overrides class C |
| D03-06 | Mutable timeline head plus immutable complete price revisions; selected timeline revision cannot overlap its own effective periods | ADMIN-PRICE-001; audit/history never rewritten; price-book expansion remains gated |
| D03-07 | Per-account row lock + conditional stock updates + append movement; reservation and local order effects share Unit of Work | INV-002; unique SKU/location, whole SKU units, DB authority and one active logical location; reservation timing class C; no product.stock field |
| D03-08 | Order commercial state, payment condition and fulfillment progress stay separate | ORDER-002/PAY-002; irreversible external outcomes recorded even after local timeout; final business transitions gated |
| D03-09 | Same-transaction event/delivery registration; relay leases and per-consumer atomic effect receipts | ADR 0016; no exactly-once external-send claim |
| D03-10 | Ordinary Search projection stays synchronous; inactive generation rebuild uses transactional catch-up markers and activation barrier | ADR 0011/0012; zero committed-source lag on active ordinary reads; no new async public indexing path |
| D03-11 | One route-claim namespace per public host/locale, including redirects/history | SEO-URL-001; title/normalization never silently changes existing URLs |
| D03-12 | Permission codes are a maintained backend catalog; roles are configurable bundles, assigned explicitly from configurable templates; no automatic broad staff grant | ADMIN-SEC-001; no arbitrary new permission string creates an executable capability |

## Cross-domain atomic workflows

Publication: validate policy+current product revision → lock required references → Catalog state/SEO route/current Search projection/Audit/Outbox together. Checkout: lock identity/ownership and cart, revalidate accepted quote, reserve approved stock, create one Order/Payment intent and histories, append events atomically. Payment reconciliation: acquire Order/Payment/Inventory participants in the common order, persist trusted evidence and guarded effects together; notifications are later consumers. Media: SQL intent/event is atomic; storage calls are outside transactions and reconciled through lifecycle claims.

The [relational model](../data/relational-model.md), [constraints](../data/constraints.md), [concurrency](../data/concurrency.md), [API conventions](../api/conventions.md), [events](../contracts/events.md) and [sensitive-data boundaries](../security/data-boundaries.md) are complementary contracts, not alternative models. All tables/operations inherit their shared conventions. Missing policy produces an explicit blocking issue, never a fake successful operation.
