# Architecture fitness rules

These durable rules implement the [Phase 02 baseline](technology-stack.md). Future implementation must pair rules with automated checks and review evidence. The table defines future enforcement, not tests already executed on nonexistent applications.

| Rule | Required enforcement / evidence |
| --- | --- |
| Daromarket owns commerce data, rules, API and Admin | Dependency/architecture review rejects authoritative commerce/CMS products; ADR 0001 |
| Storefront and Admin cannot access database or backend domain internals | Package export/import allowlists, server-secret/bundle scans and CI negative dependency checks |
| Three apps deploy independently via versioned REST contracts | Old/new consumer contract tests, schema expansion before consumer rollouts |
| Domain logic cannot exist only in frontend code | Direct API tampering/validation tests; domain owner identified per invariant |
| Product and SKU are distinct; identity is not a slug/title | Uniqueness/foreign key and variant identity/migration tests |
| Each module writes only its owned records | Owner-reviewed SQL; cross-module commands via public transaction participants |
| Module application imports form a DAG | Cycle/import check; no framework forward-reference workaround without ADR |
| Composition shares one transaction/connection when atomicity is claimed | Integration failure injection between participants; rollback leaves no partial commitment |
| Prices are backend-calculated exact money with explicit unit/scale | Reject client totals, integer/decimal boundary/rounding/reconciliation tests |
| Price, inventory and publication are independent facts | Unpriced/unavailable/unpublished/discounted matrix; missing price never equals zero |
| Inventory mutation is explicit and atomic with movement/reservation effects | Last-unit concurrent checkout, release/commit race and adjustment tests |
| Unknown policy is never a silent default | Explicit question/owner/deadline and safe abstraction; nullable/deferred fields require absence semantics, justification and transition plan |
| Order snapshots preserve accepted commercial facts | Catalog/address/price edits cannot rewrite historical order facts |
| Payment callback/return cannot directly mark Order paid | Trusted verification tests, duplicate/delayed/out-of-order callback and amount/merchant mismatch fixtures |
| Idempotency keys bind scope/operation/payload and effects | Concurrent identical retry, differing-payload conflict and in-flight recovery tests |
| External network calls never run inside retried DB transactions | Adapter boundary review plus fault/timeout tests |
| OutboxEvent and required Audit commit with owned state on one transaction/connection | Rollback of both, crash after commit before enqueue, queue outage and duplicate relay tests; pg-boss is not an outbox substitute without formally proven atomic integration |
| Jobs are at-least-once at effect boundary | Local effect + event/consumer receipt commit together; replay after lost acknowledgment; external ambiguity reconciled |
| Required outbox deliveries remain recoverable | Per-consumer completion, poison/schema-version handling, unresolved-event retention, lease expiry and receipt lifetime across retries/restore/cleanup |
| Search is an explicit rebuildable projection, never commerce display truth | Candidate IDs hydrate current owner facts before commercial filters/counts/sort/pagination; rebuild/catch-up/tombstone tests |
| Discovery lag cannot weaken price/inventory correctness | Synchronous ordinary baseline; any async path requires numeric bound, source-commit lag measurement, alert owner and tested breach fallback |
| Persian normalization is versioned and nondestructive | Yeh/Kaf, Unicode/diacritics, whitespace/ZWNJ/digits/Latin case positive and negative corpus; raw text/slugs/identifiers retained |
| Cache/CDN/analytics are not systems of record | Cache loss/rebuild tests; no analytics-derived paid status |
| Mutable public offer HTML/RSC/API/metadata is not shared-cached at MVP | Origin/CDN headers and two-replica price-change tests, prefetch/back navigation tests |
| UI, metadata and structured offers share one response snapshot | Parse rendered HTML/JSON-LD and compare price/unit/stock/revision at boundaries |
| Current quote eligibility expires by server time, not job arrival | Delayed scheduler/expiry tests and fixed injected clock |
| Instants are UTC; Jalali is explicit display/input conversion | Gregorian machine-date fixtures, time-zone/leap/boundary tests; no ambiguous date parsing |
| Storefront public pages are crawlable server HTML with correct HTTP status | No-JS crawl corpus, true 404/redirect/503 before streamed body |
| Initial Storefront rendering crosses Backend API, never PostgreSQL directly | Browser → Next → API → Domain/Application → PG; no SEO-critical client waterfall; minimal client interaction data/actions |
| Sitemap includes only unique eligible canonical 200 URLs | Whole-index dedupe/route-policy checks; test/noindex/404/redirect exclusion |
| URL retirement/facet indexing require documented evidence/policy | SEO review and approved migration map; no inferred redirects from a slug rename |
| Customer and staff sessions/grants remain separate | Cross-realm negative API tests, revocation and resource-ownership tests |
| Admin security is a Phase 03 API contract, not deferred UI work | Host-only Secure/HttpOnly/Strict cookie, same-origin ingress, CSRF/Origin/CORS negatives, rotation/logout/revocation and audit correlation |
| Admin capabilities are server-enforced, not role-name switches | Capability matrix negative tests, mass-assignment/export/bulk-row checks |
| Important Admin actions have append-oriented redacted audit | Audit insert failure aborts change; ordinary actor cannot alter/delete audit |
| Uploaded images stay private until validated/pinned/ready | Reused-presign overwrite race, malformed/oversized/pixel-bomb and reference deletion tests |
| No raw image binaries in transactional tables | Schema review; DB metadata versus object original/digest audit |
| Media SQL and object operations have recoverable partial states | Upload/DB/processing/manifest failures, shared attachment/deletion-claim guard, orphan cleanup and atomic variant-media reassignment race cases |
| No beta/RC/unsupported core dependency in production | Release/advisory check; a 0.x stable library still requires explicit maintenance/pinning |
| Exact dependency pins follow the mandatory Phase 04 compatibility spike before feature work | Complete matrix evidence, accepted committed lockfile and repeat frozen install; no silent latest; TypeScript 6.x until 7.1+ API/ecosystem/no-regression proof |
| No startup schema synchronization/migrations with runtime role | Deployment migration gate; DDL privileges absent from normal process |
| No sensitive logs/secrets/PII in normal fixtures or bundles | Redaction/secret scans and authorized export/retention review |
| Recovery must be rehearsed and provider effects reconciled | Recorded restore results; restored workers start with external sends disabled |
| No speculative microservices, Redis, Kafka or Kubernetes | New evidence, measured problem and ADR required before adding infrastructure |
| Final UI implementation waits for actual approved design assets | Design manifest/coverage and documented responsive/accessibility exceptions |

Fitness checks should test observable invariants, not mirror implementation details. Baseline performance uses the existing NFR targets and representative Iranian network/data profiles. No implementation tests should depend on real customer data or live payment capture.
