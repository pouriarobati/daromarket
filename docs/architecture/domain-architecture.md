# Modular domain architecture

Phase 02 architecture, approved core with contract hardening, 2026-09-11. Derived from the [Phase 01 domain map](../discovery/domain-map.md), [functional](../requirements/functional-requirements.md) and [Admin](../requirements/admin-requirements.md) requirements. The conceptual Order ↔ Payment arrows in discovery described business collaboration; implementation imports must not reproduce a cycle. Detailed business model rules remain gated.

Choose a **modular monolith**, one first-party backend codebase, one transactional database, one backend release artifact. API and worker processes share this artifact. Modules own business rules and persistence; they are not UI pages or independent services. A composition layer coordinates cross-module use cases without taking ownership of their invariants.

## Dependency direction

```mermaid
flowchart TD
    http["REST controllers / jobs"] --> policy["Identity + Admin capability guards"]
    http --> workflows["Checkout / publication / reconciliation workflows"]
    workflows --> catalog["Catalog"]
    workflows --> price["Pricing + Promotions"]
    workflows --> inventory["Inventory"]
    workflows --> orders["Orders"]
    workflows --> payments["Payments"]
    workflows --> seo["SEO"]
    workflows --> search["Search projection"]
    workflows --> customer["Customer + Cart"]
    workflows --> delivery["Shipping / Tax / Returns policy ports"]
    catalog --> taxonomy["Category / Brand / Attributes"]
    catalog --> media["Media reference interface"]
    customer --> identity["Identity principal reference"]
    price --> productrefs["Catalog public identity interface"]
    inventory --> productrefs
    workflows --> audit["Append Audit / Outbox"]
```

Arrows mean permitted calls/imports, not arbitrary SQL joins. Low-level domains never import workflows or controllers. Module domain code uses plain types and injected ports; framework, database, provider and clock implementations stay in adapters. No `forwardRef` workaround to normalize a circular module design. Notifications and Analytics consume committed events through worker adapters, not imports from Orders to provider SDKs.

```mermaid
flowchart LR
    command["Authorized domain command"] --> tx["Workflow Unit of Work"]
    tx --> owners["Owner application interfaces"]
    owners --> ownrows["Owned records + constraints"]
    tx --> derived["Ordinary synchronous Search / SEO participant"]
    tx --> append["Audit + Outbox in same transaction"]
    append --> commit["COMMIT business records + OutboxEvent + Audit together"]
    ownrows --> commit
    derived --> commit
    commit --> dispatch["Outbox relay reads committed events"]
    dispatch --> queue["pg-boss execution queue: delivery may repeat"]
    queue --> handlers["Idempotent Search / Media / Notification / Analytics handlers"]
```

## Module contracts and transaction ownership

All listed entities are logical candidates, **not a finalized schema**. Within each row only that owner may write its records. References use stable IDs and public query contracts. All rows prohibit direct access to other owners' repositories and reverse imports into callers. Cross-domain read composition is allowed only through reviewed, owner-exported query interfaces/views operating on the same read transaction, with field and authorization constraints intact.

| Module / requirement | Owns / principal aggregates | Public application interfaces | Permitted dependencies / additional prohibitions | Transaction ownership |
| --- | --- | --- | --- | --- |
| Identity; AUTH-001/002 | Principal, Credential, Challenge, Session; separate customer/staff realms | Authenticate, revoke, resolve principal, verify proof | Crypto/clock/notification intent ports; no commerce or Admin UI dependency | Credential/challenge consumption and session changes atomic |
| Customer; CUST-001/002 | CustomerProfile, AddressBook; optional wishlist/comparison | Read/update own profile, resolve address snapshot | Identity references and Catalog IDs; no credential ownership | Profile/address edits; shared identity merge only via approved workflow |
| Catalog; CAT-PROD/VAR/STATE-001 | Product, SKU/Variant, product-category/brand/media associations, publication revision | Edit draft, resolve sellable identity, validate/publish/archive | Category, Brand, Attributes, Media interfaces; no Pricing/Inventory imports or UI-driven saleability | Product/options uniqueness, associations and revision; publish coordinator adds SEO/Search/Audit |
| Category; CAT-TAX-001 | Category tree, labels/order, hierarchy version | Validate parent, move, resolve path/ancestor IDs | No Product reverse dependency; coordinator checks affected references | Tree changes reject cycles; URL changes coupled through SEO workflow |
| Brand; CAT-BRAND-001 | Brand identity/status and descriptive content | Create/edit/archive, resolve published brand | Media references; no dependent-product mass writes | Brand state plus explicit archive impact workflow |
| Attributes; CAT-ATTR-001 | AttributeDefinition, Value, dimension classification | Validate assignments/option sets, edit definitions | No Catalog reverse dependency; referenced definitions cannot silently change meaning | Definition/value rules, separate informational and variant dimensions |
| Pricing; PRICE-001/002 | PriceBook/PriceRevision, effective intervals, comparison/selling money | Quote SKU set at instant, change price, explain basis | Catalog public identity; Promotions effects supplied to quote workflow, not cyclic calls | Exact monetary updates/history; quote guarded by revision at commitment |
| Inventory; INV-001/002 | StockAccount, Movement, Reservation, source revision; location/lot scope gated | Assess, reserve, commit, release, adjust, reconcile | Catalog identity and StockSource port; no Orders repository calls | Conditional quantity changes, movements and reservation transitions atomic |
| Promotions; PROMO-001/002 | PromotionPolicy, Eligibility, Redemption/Hold if approved | Evaluate effects, hold/consume/release entitlement | Receives immutable quote/customer facts; no Pricing reverse dependency | Limited-use consumption synchronized with order commitment |
| Search; SEARCH-001–004 | Normalized search documents/projection version; no price truth | Query candidates, project revision, rebuild, explain ranking | Owner-exported catalog/taxonomy facts; cannot publish product or decide purchasability | Projection updates participate in publication/edit workflow; rebuild separately versioned |
| Cart; CART-001–004 | Cart, CartLine, ownership token, revision | Add/change/remove intent, retrieve, approved merge | Catalog identity; quote facts supplied, not stored as authoritative totals | Revision-safe intent changes; no stock reservation merely by adding to cart |
| Checkout; CHECKOUT-001–004 | CheckoutAttempt, accepted quote reference, idempotency outcome | Quote, validate eligibility, submit, resume | Workflow coordinator calls Cart, Customer, Pricing, Promotions, Inventory, Shipping, Tax, Orders, Payments | Owns transaction coordination; participants keep invariants; external calls outside transaction |
| Orders; ORDER-001–003 | Order, immutable line/address/money snapshots, transition history | Create pending commitment, apply guarded transition, customer/staff reads | Immutable input facts, not live foreign-domain reconstruction; no Payments/Inventory import | Order state and history; workflow adds inventory/payment/audit atomically |
| Payments; PAY-001–003 | Payment, PaymentAttempt, Verification, CallbackReceipt, ReconciliationIssue | Initiate intent, record trusted verification, reconcile, request approved refund | Provider port; no Orders import or direct paid-status edit | Attempt/evidence uniqueness, amount matching and settlement facts; reconciliation coordinator applies Order effect |
| Content; CONT-001/002 | Article/Page, Revision, Review/Publication, contextual product links; optional moderated Review | Draft/review/publish, resolve public content | Media and stable Catalog references; no merchant rule inferred from prose | Revision/publication audit; SEO/Search added by workflow; qualified review gate unresolved |
| SEO; SEO-URL/META/DATA/MAP-001 | RouteIdentity, SlugHistory, Redirect, IndexPolicy, MetadataRevision | Resolve route, validate change, render policy data, enumerate eligible URLs | Receives publication facts; no live price ownership or cross-domain canonical edits | Unique route claims and redirect-loop checks; coordinated with publication |
| Media; CAT-MEDIA-001 / ADMIN-MEDIA-001 | MediaAsset, UploadIntent, derivative metadata, lifecycle status | Authorize upload, finalize validation, obtain safe reference, retire | Object storage/decoder ports; cannot mutate product associations | Asset state/outbox; object operations recoverable outside DB transaction |
| Notifications; NOTIFY-001 | DeliveryIntent, TemplateVersion, Attempt status | Enqueue approved template/context, deliver, retry | Receives minimum facts from outbox; no commerce writes or credential logging | Delivery deduplication and result; provider send is external |
| Admin/RBAC; ADMIN-SEC-001 | StaffGrant, Role, Permission, assignment/version | Authorize capability/resource, manage grants, enumerate current permissions | Identity staff principal; no second catalog/order model | Grants + audit + revocation/version invalidation atomic |
| Audit; ADMIN-AUDIT-001 | Append AuditEvent, redacted diff, request/cause IDs | Append inside command transaction; restricted search/export | Immutable actor/resource facts; no mutating caller dependencies | Required audit insert failure aborts privileged command |
| Outbox infrastructure; NFR-INT-001 / NOTIFY-001 | OutboxEvent envelope persistence, required-destination delivery/lease state; publishers own event meaning | Append using owning Unit of Work, claim/acknowledge deliveries, reconcile, controlled cleanup | No business mutations or payload reinterpretation; consumers own effect receipts | Authoritative mutation + OutboxEvent atomic; relay/pg-boss work only after commit |
| Analytics integration; ANALYTICS-001 | Approved EventEnvelope, delivery/deduplication ledger | Forward event, reconcile delivery | Committed redacted events only; never financial source of truth | Unique event delivery tracking; failure does not roll back purchase |
| Shipping / fulfillment; CHECKOUT-002, ADMIN-OPS-001 | ShippingQuote, fulfillment intent/reference; carrier model gated | Quote validated destination, assess eligibility, record fulfillment event | DeliveryPolicy/provider ports; cannot infer free-shipping threshold from marketing | Quote version accepted at checkout; external carrier effects reconciled |
| Tax; CHECKOUT-003 / Q-PRI-01 | TaxCalculation policy/version and breakdown facts | Calculate from explicit jurisdiction/product/customer facts | Finance-approved rules; no silent zero-tax fallback | Exact breakdown snapshotted with accepted quote |
| Returns; PAY-003 / Q-FUL-02 | ReturnCase and allowed disposition, if launch scope confirmed | Assess request, approve authorized disposition | Workflow coordinates Orders/Payments/Inventory; no unilateral refund/restock | Guarded return transition and audit; external refund asynchronous |

## Explicit coordination cases

Publication coordinates Catalog/Content validity, usable Media references, SEO route eligibility and the PostgreSQL Search projection in one transaction. Category/brand edits likewise update affected search facts and route identities through a bounded workflow. Large changes stage revisions and publish atomically; they must not lock an unbounded catalog transaction.

Retain synchronous ordinary Search updates as the MVP baseline. An asynchronous discovery path may be designed only with the explicit Phase 03 lag budget/monitoring/breach contract in [Search](search-cache-jobs.md#discovery-freshness-and-commerce-correctness); it never changes authoritative publication/price/inventory ownership. Search returns candidate IDs/ranking to a backend read composer; current owner views supply customer-facing facts, filters/counts and eligibility in one primary snapshot. Raw projected price/stock and copied index text cannot become commercial display truth.

For any operation requiring durable asynchronous follow-up, the publishing domain defines the immutable event and calls the shared outbox append adapter on the same Unit of Work connection as its mutation. Required insert failure rolls back the operation. Relay leases, queue acceptance and per-consumer completion are separate states; neither pg-boss being in the same database nor a direct after-commit send proves atomic business delivery. See [event fields, ownership, failure recovery and retention](search-cache-jobs.md#background-jobs-and-outbox). This is integration messaging, not event sourcing.

Checkout and payment reconciliation share a Unit of Work across owner application interfaces, never separate connections pretending to be one transaction. A common database enables constraints and atomic effects without network sagas. The initial database role can technically reach multiple modules; architecture enforcement is CI/import rules and owner-reviewed SQL, not a false claim of physical database isolation. Admin/customer authorization is enforced independently of module boundaries.

Unknown stock source, seller count, batch/expiry/recall rules, currency and shipping policy remain explicit [Phase 03 gates](open-question-impact.md). The architecture provides ports and workflow boundaries; it does not invent a single seller, warehouse, tax regime, cart lifetime or reservation duration. Promoting seller/lot/location into detailed keys requires those answers before schema freeze.
