# Search, cache and asynchronous work

Decision baseline: PostgreSQL normalized search with pg_trgm; no dedicated search cluster, no Redis; PostgreSQL-backed pg-boss jobs with transactional outbox. Requirements SEARCH-001–004, DISC-001, PRICE-002, INV-001/002, NOTIFY-001, ANALYTICS-001, NFR-INT-001 and NFR-OBS-001. [Phase 01 search](../discovery/search-current-state.md) observed Persian/Arabic pair equivalence and one failed typo, not validated autocomplete or advanced relevance.

## Persian search

The observed shop reports about 1,754 results; this is not a traffic estimate or final database size. PostgreSQL alone is a proportionate MVP choice. Meilisearch/Typesense provide dedicated typo/autocomplete/facet features; OpenSearch offers richer analyzers and operations. Their extra deployment, memory, reindex and stale-projection burden is not justified by current Must requirements. Revisit after an approved relevance corpus or measured latency/size fails the SQL baseline; first try index/query tuning. Engine selection would then need Persian-specific acceptance evidence, not generic feature claims.

Phase 03 must design an explicit, Search-owned **Search Projection** with product/resource ID, source revision, normalization version, projection generation and searchable fields. Do not scatter normalization/ranking expressions throughout Product repositories. Evaluate field-weighted product title, brand, categories/ancestors, useful SKU lookup terms and approved searchable attribute definitions/values; keep product-level and SKU-level matches distinguishable. Search owns retrieval/ranking data only. Owners retain authoritative text, identity, publication, pricing and inventory.

Maintain original text for display and use the same versioned normalization pipeline for indexing and queries. The Phase 03 Persian corpus must evaluate the following before freezing normalization rules:

| Input distinction | Required evaluation / preservation rule |
| --- | --- |
| Arabic Yeh / Persian Yeh | Evaluate ي → ی retrieval equivalence; keep original spelling |
| Arabic Kaf / Persian Kaf | Evaluate ك → ک retrieval equivalence; keep original spelling |
| Unicode normalization | Compare canonical NFC with any proposed compatibility normalization; do not adopt NFKC indiscriminately or rewrite identifiers |
| Diacritics and tatweel | Test optional retrieval folding against meaningful distinctions, combining marks and false positives; display text stays unchanged |
| Whitespace | Normalize permitted space variants, trim and collapse repeated spacing without inventing word boundaries |
| Zero-width non-joiner | Test preserved and whitespace-equivalent ZWNJ tokens, joined/separated spellings and false matches; never blindly concatenate all words |
| Arabic/Persian digits | Evaluate equivalent numeric retrieval forms, retaining original content and exact SKU/barcode identity rules |
| Mixed Latin case | Specify deterministic case folding for retrieval, including mixed Persian/Latin brand and model names; case-sensitive identifiers retain an exact-match path |

Include positive equivalences, negative non-equivalences and collision cases for real approved vocabulary, titles, attributes, brands and identifiers. Do not destroy meaningful Persian distinctions without testing. Normalization changes require a new version, corpus approval and generation rebuild; they never destructively normalize stored slugs, SKU/barcode identity, original warnings or display copy. Synonyms require explicit reviewed scope.

Rank deterministic exact SKU/title matches before title token/prefix matches, then approved brand/category/attribute matches, then optional trigram similarity. Stable ID is the final tie-breaker; no unapproved clinical relevance claims or paid ranking. PostgreSQL's trigram indexes support substring/similarity retrieval, but short queries can be expensive and there is no assumed complete Persian linguistic analyzer. Use bounded query length, term count, result count and timeout; short queries take a limited prefix/exact path. Full-text `simple` tokenization may assist token matching; do not claim stemming/semantic accuracy. [PostgreSQL pg_trgm](https://www.postgresql.org/docs/18/pgtrgm.html).

Product search and content search are separate contract scopes. Products can return brand/category facets; those are not article results. Empty-query MVP recommendation is browse mode with explicit empty-query semantics, pending SEARCH-003 approval. No-result response returns safe recovery links. Typo suggestions/autocomplete are deferred until SEARCH-004 scope/relevance approval; the query interface supports them without making an engine mandatory.

## Discovery freshness and commerce correctness

These are separate contracts. Discovery freshness controls when a changed title or attribute affects membership/ranking. Commerce correctness controls the authoritative information returned about every candidate now. Search must not supply a displayed offer, stock flag, product title or publication decision from an old index document.

The retained MVP baseline updates ordinary Catalog/taxonomy/brand/content normalized projections in the owning publication/edit transaction through a Search participant: there is no post-commit discovery lag for those operations. Bulk work remains bounded and revisioned. Search cannot import Catalog internals or own publication. Asynchronous indexing is permitted only with an explicit controlled discovery-lag bound, not an implicit relaxation of commerce correctness. Phase 03 must specify a numeric maximum lag, measurement from source commit to active projection, owner, alert threshold and breach response for each asynchronous path before its contract is accepted. No arbitrary lag/SLO is approved here. Until that design is accepted, keep transactional ordinary updates and keep the active generation receiving them throughout rebuilds.

Phase 03 must define this backend read path:

1. In a bounded primary read-only REPEATABLE READ snapshot, Search determines candidate product/SKU IDs, ranking and matched-field evidence using an explicit active projection generation.
2. A commerce read composer joins owner-exported Catalog/publication, Pricing/Promotions, Inventory, Category/Brand and Media read contracts in the same snapshot and evaluation instant. It removes currently unpublished/ineligible candidates and supplies current customer-facing text, exact money, effective offer and purchasable inventory state. Unknown/unavailable authoritative data cannot fall back to index values.
3. Apply commercial price/availability filters and sorts to authoritative eligible facts before pagination. Facets/counts must cover the defined full candidate relation, not a truncated ranked page or stale index fields. Bound query cost; an alternative approximate count needs a separately explicit contract and cannot masquerade as an exact total.
4. Return one DTO containing hydrated cards, counts, pagination, commercial revisions/evaluation time and required discovery generation/freshness diagnostics. Storefront uses this DTO for server HTML and structured data; client components receive only interaction data. Checkout independently locks/revalidates commercial facts before commitment.

If an asynchronous path exceeds its approved bound, use a tested bounded authoritative lookup or report discovery unavailable/degraded; do not silently serve indefinitely old candidates, invented empty results or cached commercial values. Even within the discovery bound, a stale candidate may be removed by hydration and a newly matching product may be absent; this limitation must be tested and documented. Direct product/route and commercial reads do not depend on index catch-up. See [Storefront response freshness](storefront-seo-architecture.md).

Rebuild asynchronously into a new projection generation from a consistent source watermark, replay revisions after that watermark, validate counts/checksums/corpus, then atomically switch the active generation. Per-entity revision guards prevent old retries overwriting newer documents; tombstones handle archived/deleted content. Keep the old generation until verification succeeds. A failed rebuild leaves the previous active generation plus normal transactional updates intact. Projection loss may degrade search to bounded authoritative exact lookup with visible degraded status, never fabricated results. Any future external engine follows outbox indexing, deduplication, lag monitoring, rebuild/catch-up and authoritative offer hydration rules; stale absence and facet counts must be reported/tested.

## Cache decision and invalidation

| Layer / data | MVP policy | Invalidation / failure |
| --- | --- | --- |
| Product, current price, inventory, promotions | No cross-request API/HTML/RSC data cache | Next origin response reads committed primary facts; time-bound eligibility checked on read |
| Category/brand results and SEO metadata | No cross-request mutable-data cache | Same snapshot resolver; no stale redirect/canonical fragment |
| Private carts/checkout/account/Admin | private, no-store everywhere | Revalidate after mutations; never shared cache |
| Request-local repeated read | Deduplicate one DTO per request | Lifetime ends with request; no user-crossing key |
| Immutable JS/CSS/font/media derivative | Content/revision-addressed CDN/browser cache | New object URL on change; deletion/purge per media retention policy |
| In-process configuration | Nonsecret immutable release config only | Restart/release; no session/permission/stock truth |
| Redis / distributed cache | Deferred | Revisit only for measured hot reads or distributed limits that PostgreSQL cannot meet |

Correctness costs more origin reads. Compensate with bounded aggregate queries, images/static CDN, small JS and measured database capacity, not stale offers. A future cache-invalidation job must have durable event ID, affected version and retry/lag monitoring; until then no invalidation queue is required for commerce HTML. Media/CDN retirement may still require asynchronous purge. Authentication revocation and distributed OTP attempts use authoritative PostgreSQL records; a per-process counter alone is insufficient across replicas.

## Background jobs and outbox

Use pg-boss 12 on the same PostgreSQL cluster in an isolated infrastructure schema, not Redis/BullMQ or Kafka. Cron alone lacks durable work receipt/retry; a bespoke durable queue adds unnecessary lease/retry maintenance. **pg-boss is the execution queue, not a substitute for the transactional outbox.** Merely sharing a database does not prove queue insertion shares the business connection/transaction. No such atomic pg-boss integration has been proven or selected. Removing the outbox would require a reviewed ADR and formal evidence of atomic persistence with every owning business transaction, including rollback/crash tests; a library claim is insufficient.

For every domain operation requiring durable asynchronous follow-up, the workflow opens one PostgreSQL transaction/connection, mutates authoritative owner records, inserts the required OutboxEvent(s) and required Audit, then commits. A failed outbox insert aborts the business mutation. Queue enqueue and provider calls occur after commit. Neither an in-memory after-commit callback nor a direct queue send after the mutation can be the only record of the required work.

**Guarantee: if the business transaction commits, its corresponding durable integration event is not lost at the application delivery boundary.** The event remains recoverable until required deliveries are accounted for; a queue/provider outage cannot erase it. This relies on the same PostgreSQL durability as business data, not a claim of surviving unbounded database/backup loss or achieving immediate external delivery.

```mermaid
sequenceDiagram
    participant A as Authorized application workflow
    participant D as PostgreSQL primary
    participant R as Outbox relay
    participant Q as pg-boss
    participant C as Idempotent consumer
    A->>D: BEGIN on one connection
    A->>D: Mutate authoritative business data
    A->>D: INSERT OutboxEvent and required Audit
    A->>D: COMMIT all or ROLLBACK all
    R->>D: Claim committed pending delivery with bounded lease
    R->>Q: Enqueue event ID + consumer identity
    Q-->>R: Durable queue acceptance
    R->>D: Record enqueue acknowledgment
    Q->>C: Deliver (may repeat)
    C->>D: Atomic local effect + event/consumer receipt
    C-->>Q: Acknowledge only after durable outcome
```

### Outbox ownership and event contract

The emitting domain owns event meaning, payload schema and source revision; its application workflow must append it inside the owning Unit of Work. A shared backend infrastructure adapter owns append persistence, relay leases/delivery bookkeeping and cleanup mechanics, with no independent business writes. Consumer owners own effect receipts, retry classification and recovery. Phase 03 defines these logical records and invariants; this document creates no database schema.

| Contract field / concept | Required semantics |
| --- | --- |
| Event identifier | Immutable opaque globally unique `eventId`, assigned at append; preserve through retries/replay; distinct from each queue job ID |
| Aggregate/resource identity | Owning domain, resource type and stable resource ID; include source/aggregate revision where ordering matters; never use a mutable slug as identity |
| Event type and version | Stable namespaced event type plus explicit payload schema version; source revision and normalization/transform version are separate concepts |
| Payload | Bounded schema-validated minimum immutable facts and stable references; no ORM serialization, credentials, OTPs, signed URLs or indiscriminate PII snapshots; retain the facts needed for deterministic handling or explicitly require a current-state lookup |
| Time | `occurredAt` is an authoritative UTC occurrence instant; do not infer commit order from timestamps alone |
| Correlation | Server-controlled request/correlation ID, causation ID and originating actor/system reference when permitted; asynchronous spans link to this cause rather than keeping a request open |
| Processing state | Event body stays immutable; separate per-required-consumer delivery state distinguishes pending, leased, enqueued, completed and dead-letter/explicitly resolved outcomes |
| Retry bookkeeping | Attempts, next eligible time, bounded lease/owner token, sanitized last failure and last progress time; enqueue acknowledgment is not consumer completion |
| Delivery identity | Stable unique `(eventId, consumerIdentity)` for each required destination; fan-out cannot mark the whole event complete when only one destination accepted it |

Phase 03 must define how required destinations and contract versions are recorded durably and remain resolvable across deployments. Unknown event versions are parked with alerts; they are not silently acknowledged. Ordered state projections use source revision guards, tombstones and catch-up/rebuild on gaps. Do not promise global FIFO from a timestamp or pg-boss. Events that require every intervening fact must retain/replay those facts rather than skipping revisions as a latest-state index may do.

### Relay, consumer and failure contract

The relay claims bounded committed deliveries with transactional locking/leases, releases database locks before enqueue, and records acceptance only after pg-boss durably accepts the job. An expired claim is retryable. The consumer carries event and consumer identity through all retries. Important local effects and the deduplication receipt commit in one owner-controlled transaction; an already completed receipt returns success without repeating effects. Unique constraints/state guards arbitrate concurrent duplicates.

Delivery transitions are conditional and monotonic under a lease/version token: a late relay acknowledgment cannot regress a completed/explicitly resolved delivery to enqueued, and an expired claimant cannot overwrite a newer claim. Consumer completion receipts remain authoritative for delivery reconciliation even when the relay acknowledgment arrives later. Phase 03 must specify that race and state mapping explicitly.

| Failure boundary | Required recovery / verification |
| --- | --- |
| Business mutation or outbox insert fails before commit | Roll back both; no event may describe an uncommitted operation |
| Business commit succeeds; process dies before enqueue | Relay later discovers the committed pending event without any in-memory hook |
| Queue unavailable or enqueue result ambiguous | Keep pending/retryable delivery; retry with original identity; never mark completed or drop event |
| Queue accepted; relay dies before recording acceptance | Delivery can be enqueued again; consumer effect deduplication prevents duplicate local effects |
| Consumer effect commits; process dies before queue acknowledgment | Redelivery sees its durable receipt and acknowledges without reapplying the effect |
| External send succeeds but response/receipt is lost | Use a stable provider idempotency key/query if supported; otherwise record ambiguity and reconcile or accept an explicitly documented duplicate-risk policy for noncritical messages; never claim exactly-once external delivery |
| Enqueued work disappears through queue retention, operator action or recovery | Reconciler compares required deliveries with consumer receipts and reschedules missing unfinished work; queue retention must cover execution/retry deadlines |
| Out-of-order or poison event | Revision/schema guards stop harmful effects; park with owner and sanitized reason, retain original identity and recover via controlled replay or rebuild |

Search indexing/rebuild, media processing, notifications and analytics forwarding follow this contract whenever asynchronous follow-up is required. Ordinary synchronous Search updates remain transaction participants; their existence does not justify sending other required events outside the transaction. Future non-critical cache invalidation uses the same durable path; current MVP has no mutable commerce cache to invalidate. Financial jobs retain the stronger [payment reconciliation rules](commerce-data-architecture.md).

| Work | Async reason / completion rule |
| --- | --- |
| Media decode/variants/purge/orphan cleanup | CPU/storage latency; asset becomes usable only after validated ready state |
| Search generation rebuild / bulk indexing | Bounded batches; activation only after catch-up/validation; ordinary publish projection is synchronous |
| Notifications / OTP delivery | Provider latency/outages; expired OTP jobs never deliver a newly valid proof |
| Payment verification/reconciliation | Provider uncertainty and delayed callback recovery; verified financial effects through owner workflow |
| Reservation expiry / scheduled content | Idempotent state check under lock; current-time validity enforced even when worker delayed |
| Sitemap integrity/candidate preparation | Periodic checks; actual sitemap response still filters current route eligibility |
| Analytics forwarding | Privacy-filtered authoritative event delivery; deduplicate revenue IDs |

Use bounded retries with exponential backoff and jitter, classified retryable versus permanent errors, provider-specific rate limits and execution timeout. Lease duration must exceed or heartbeat legitimate work; a lease expiry can cause duplicate execution. Long tasks checkpoint and renew ownership; shutdown drains or releases leases. Financial handlers serialize by attempt/aggregate and protect effects with database uniqueness/state guards. Queue priority and concurrency isolate OTP/payment reconciliation from image/rebuild work. Replays preserve the original event and causal identity.

After retry budget/deadline, retain a dead-letter record with sanitized failure code, attempt count, correlation ID and next responsible operator. Separate relay failures from consumer failures. Provide permissioned inspect/retry/explicit resolution workflows and audit manual replay. Replay preserves event/consumer identity; it does not bypass receipt or revision guards. Cancelling required work needs an authorized recorded resolution, not silent deletion. Alert on oldest pending outbox delivery, enqueue-to-completion age, search lag, dead-letter growth and aged payment unknowns.

Phase 03 must define approved retention windows, cleanup eligibility and operator ownership for event payloads, delivery states, effect receipts and queue records separately. Never age-delete pending, ambiguous, dead-letter or otherwise unresolved required deliveries. Cleanup of completed events requires every required destination completed or explicitly resolved, elapsed approved replay/reconciliation horizon and no retention hold. Receipt/deduplication lifetime must cover all possible replay, queue retry, backup restore and re-enqueue paths; a replay after receipt expiry requires a guarded recovery/rebuild, not a fresh unguarded effect. Delete in bounded audited batches under dedicated maintenance policy, preserving financial/audit truth independently. PII payload expiry conflicts require explicit minimal-payload/redaction policy and operator resolution before retention rules are finalized.

Review pg-boss schema migrations separately; normal API/worker roles cannot auto-migrate at startup. Queue backup/recovery restores durable intents and reconciles external sends before replay. Required acceptance tests inject failure at every boundary in the table, exercise multiple relay/consumer replicas and demonstrate that committed events remain discoverable throughout retry/dead-letter/cleanup transitions.

Operational version evidence: [pg-boss releases](https://github.com/timgit/pg-boss/releases) and [project docs](https://timgit.github.io/pg-boss/). No jobs, indexes or cache configuration are implemented in this phase.
