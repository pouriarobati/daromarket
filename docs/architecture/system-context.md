# Target system context

Phase 02 decision baseline, 2026-09-11. Requirements: OWN-001, API-001/002, OPS-001, NFR-SEO-001, NFR-SEC-002, NFR-OBS-001. The [Phase 01 summary](../current-state.md) describes the existing site; this document describes the recommended future system, not an observed deployment.

Daromarket owns Storefront, Admin, API, domain policies, transactional records and background handlers. Infrastructure vendors supply execution, persistence and delivery, not the commerce model or staff workflows. No approved final designs exist: architecture may proceed; final Design System and pixel-level UI implementation may not.

```mermaid
flowchart LR
    visitor["Visitor / customer"] --> edge["HTTPS ingress / CDN"]
    staff["Authorized staff"] --> admin["First-party Admin"]
    edge --> store["First-party Storefront SSR"]
    store --> api["First-party Backend / REST API"]
    admin --> api
    subgraph owned["Daromarket application boundary"]
        store
        admin
        api --> domains["Modular commerce domains"]
        worker["Backend worker process"] --> domains
    end
    subgraph infra["Infrastructure / provider boundary"]
        db[("PostgreSQL: commerce, sessions, outbox, jobs")]
        search["Search projection in PostgreSQL"]
        cache["Request-local cache; immutable asset delivery"]
        objects["S3-compatible object storage"]
        pay["Payment provider adapter endpoints"]
        notify["SMS / email providers"]
        telemetry["Redacted observability sink"]
        analytics["Approved analytics projection"]
    end
    domains --> db
    domains --> search
    worker --> db
    worker --> objects
    admin -. "Authorized quarantine upload" .-> objects
    objects --> edge
    store --> cache
    domains --> pay
    pay -. "Untrusted callback; verify server-side" .-> api
    worker --> notify
    worker --> analytics
    api --> telemetry
    worker --> telemetry
    store --> telemetry
```

The database contents and object originals belong to Daromarket even when externally hosted. Search/cache/analytics are rebuildable projections. A separate search cluster and distributed cache are absent from the MVP. The worker is the same backend artifact under a different process role, not a separate domain service.

| Boundary | Synchronous interaction | Failure behavior / authority |
| --- | --- | --- |
| Storefront/Admin → API | Versioned HTTP contracts; user context validated by API | Fail visibly; no fallback fake commerce data |
| API → PostgreSQL | Owner-controlled queries and local transactions | No checkout commitment when authoritative state is unavailable |
| API → payment provider | Time-bounded initiation/verification via adapter | Unknown result stays pending reconciliation; browser return is not proof |
| Admin → object storage | Short-lived upload authorization for one quarantine key | Unverified bytes are never published |
| Worker → SMS/email | Durable, deduplicated delivery intent | Retry without changing order/payment truth |
| Application → telemetry/analytics | Redacted, bounded asynchronous export | Failure must not block purchase correctness; audit remains transactional |
| CDN → public media/assets | Immutable versioned delivery | Origin fallback where approved; never shared-cache private responses |

External host, storage/CDN, payment, SMS/email and analytics contracts remain unknown. See [deployment](deployment-architecture.md), [media](media-architecture.md), and [open-question impacts](open-question-impact.md). This diagram is a context model, not infrastructure configuration.
