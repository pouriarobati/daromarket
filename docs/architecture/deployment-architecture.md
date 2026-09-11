# Deployment, observability and operations

Decision: portable Linux OCI containers on a regional VM/container host, separate Storefront/API process pools, static Admin delivery and the same backend image in worker mode. PostgreSQL primary and S3-compatible storage are private infrastructure dependencies. No mandatory Vercel, Kubernetes, serverless database or cloud-specific commerce service. Requirements NFR-AVAIL/PERF/SCALE/OBS/REC/PRIV, OWN-001 and Q-INF-01/02.

Previous state has no confirmed host, traffic profile or SLO. Containers provide repeatable builds and vendor exit options; bare VM application installs complicate parity/rollback, proprietary serverless adds platform/network/connection constraints, and Kubernetes adds an unproven operations burden. Choose containers; prefer managed PostgreSQL/storage where the provider passes control/restore tests, while retaining documented self-hostable formats. This does not claim Iranian providers already satisfy those tests.

```mermaid
flowchart TD
    internet["Customers / crawlers"] --> edge["TLS ingress + static/media CDN"]
    staff["Staff browser"] --> adminedge["Separate Admin host / ingress"]
    edge --> sf["Storefront Node containers"]
    adminedge --> adminstatic["Versioned Admin static bundle"]
    edge --> api["API containers: customer/public routes"]
    adminedge --> api
    sf --> api
    api --> pg[("Private PostgreSQL primary")]
    worker["Backend worker containers"] --> pg
    worker --> s3["S3 originals / quarantine / derivatives"]
    s3 --> edge
    api --> providers["Approved payment endpoints"]
    worker --> messages["SMS / email endpoints"]
    sf --> obs["Private logs / metrics / traces / alerts"]
    api --> obs
    worker --> obs
    pg --> backup["Separate encrypted backup failure domain"]
    s3 --> backup
```

Arrows omit return traffic. No public database, queue-admin console, raw originals or telemetry endpoint. Production sizing/replica count and failover topology follow measured load and approved SLO, not an arbitrary promise. A single primary is an intentional initial write boundary and a failure concentration; standby/managed failover is selected during production capacity design if required by Q-INF-01.

## Iranian infrastructure acceptance

Test candidate host regions from representative Iranian fixed/mobile networks: p50/p95 latency, packet loss, DNS/TLS, image upload/download, payment callback ingress and outbound gateway/SMS reachability. Verify provider contracts, allowed account/geography, billing, support language/hours and data-location obligations with the owner. No unsupported claim that a foreign service is available or that an Iranian service is incompatible.

Keep Storefront/API/database near one another to limit SSR round trips. Avoid public fonts/scripts on international hosts in the critical path. Test internet interruption: durable pending payments and SMS jobs must recover, media must not disappear because local disk is ephemeral, and authentication never fails open. Mirror/cache approved container and package artifacts with digest verification so deployment does not require live international package downloads. Do not run install/build commands on production boot. Provider access limitations are procurement gates, not permission to evade service terms.

Require Linux container support, correct clock sync/ICU Persian data, TLS/private network controls, persistent PostgreSQL volumes/PITR, pg_trgm availability, S3 presign/checksum/versioning/CORS behavior, CDN header/purge controls, backup export and a tested exit path. Measure costs for origin traffic (no mutable HTML cache), object egress, database IOPS, backups, SMS and monitoring; no cost figures are invented.

## Observability baseline

Select OpenTelemetry stable JavaScript trace/metric APIs/SDK and structured JSON application logs. Export through a private OTLP-compatible observability service; the sink vendor, collector distribution and retention are procurement decisions before deployment, not a chosen commerce dependency. Require searchable correlated logs, persistent trace storage, metric dashboards, actionable alerts and controlled export. This is one instrumentation architecture; it does not declare an unselected monitoring product installed. A proprietary-only APM SDK is rejected because it increases migration/data-routing coupling. A full self-hosted monitoring suite is deferred until regional service availability/operations cost is evaluated.

OTel JS traces/metrics are stable; logs are still Development and browser instrumentation experimental in the checked documentation. Use stable server signals and ordinary JSON logs rather than making experimental browser/log SDKs core dependencies. [OTel JS status](https://opentelemetry.io/docs/languages/js/). Exporter/collector maturity must be reviewed per component, not inferred from the umbrella project's name; version-matched stable signal components are pinned during implementation. Telemetry outages use bounded buffers/drop metrics and never block commerce, while required audit remains a database transaction participant.

Logs contain time, service/release/environment, severity, route template, safe error code, request/trace/cause IDs and opaque order/attempt/job references where permitted. Do not log raw URLs/query searches, request bodies, credentials, OTP, contact/address, provider secrets or SQL parameters. Validate incoming correlation IDs and generate a server ID; external trace baggage is untrusted and bounded. Error tracking groups safe exception fingerprints by release/route; private stack/source maps stay restricted, not in public bundles. Browser error/RUM collection is minimal, privacy-reviewed and redacted separately from server tracing.

Measure request count/errors/latency, DB pool wait/locks/transaction retries, quote conflict and oversell prevention, payment initiation/verification/unknown-age/mismatches, callback duplicates, outbox/job age/retries/dead letters, upload rejection/processing latency, search latency/no-results and projection generation, and backup age/restore results. Do not put customer/order IDs in high-cardinality metric labels. Trace checkout → SQL transaction → provider attempt and worker causation with safe identifiers; do not hold spans open for days waiting on payment.

Health separates liveness (process event loop), readiness (configuration and required database/schema compatibility), and dependency degradation (SMS/gateway/search export). An external SMS outage should not restart every API container. Worker heartbeat and oldest job age have separate checks. Alert owners/runbooks must exist for payment unknown backlog, audit write failure, backup lag and database pressure. Thresholds derive from measured baselines and Q-INF-01; no SLA is claimed.

## Environment model

| Environment | Data / identities | Storage/search | Payments/messages/telemetry |
| --- | --- | --- | --- |
| Local | Separate disposable DB; controlled synthetic fixtures; no copied customer PII | Local/test object namespace, separate projection; compatible tools selected when implementation authorized | Provider test doubles or sandbox only; message sink; developer telemetry |
| Test / CI | Per-run isolated DB, migration and race fixtures | Unique ephemeral buckets/prefixes and projection generation | Deterministic callback/failure fixtures, no real recipients or merchant credentials |
| Staging | Separate DB/credentials, masked approved sample only | Separate bucket/account policy and host; access-controlled/noindex | Sandbox merchant only, recipient allowlist, distinct alerts/telemetry |
| Production | Live least-privilege identities and approved retention | Separate storage credentials/buckets, public derivatives only | Live provider keys only after explicit integration/capture authorization; production telemetry |

Use validated runtime configuration and a documented variable inventory with owner, required/default behavior and public/secret classification. Secrets are injected by the platform from environment-specific secret stores; do not place them in image layers, source, build arguments or `NEXT_PUBLIC_*` values. Validate safe boot and reject missing required secrets; never silently fall back from live to sandbox or vice versa. Rotation must support overlapping credentials where provider contracts require it. Do not invent actual secrets or configure infrastructure now.

## Future CI/CD gates

Before any feature development in an explicitly authorized Phase 04 Bootstrap, execute the full [exact-version compatibility spike](technology-stack.md#mandatory-phase-04-compatibility-matrix). It must prove installation, TypeScript compilation, Next/Admin production builds, Nest/Fastify startup, OpenAPI generation/Ajv validation, PostgreSQL/pg/Kysely query and migration execution, pg-boss startup, OpenTelemetry initialization and lint/test compatibility. Commit the accepted pnpm lockfile and reproduce a frozen install. An unresolved incompatibility blocks feature work; no silent latest or family substitution. This gate is additional to the recurring release checks below, not something that waits until the first release.

1. Reproducible install with pinned Node/package manager and frozen reviewed lockfile; dependency lifecycle scripts allowlisted, secret/dependency/license/image checks and software bill of materials.
2. Lint, typecheck, import/cycle boundaries, deterministic contract/client generation, OpenAPI compatibility and schema/serialization fixtures.
3. Domain unit tests and real PostgreSQL integration tests for constraints, locks, idempotency, payment replay and outbox atomicity. External providers use isolated adapters/sandboxes.
4. API authorization/ownership/error/abuse tests and E2E for discovery, product variants, cart, allowed checkout and Admin workflows. Include Persian, mobile/desktop, accessibility and UI/JSON-LD parity; no production transactions.
5. Build each app independently; validate route/status/meta/sitemap corpus, asset size/performance budgets, supported versions and no secrets in bundles. Selected-version combinations must pass these checks before a release is called compatible.
6. Migration dry-run from empty and previous-release data snapshot; SQL/lock/duration/backfill review, rollback/forward recovery and app N/N-1 compatibility. Queue schema upgrades included.
7. Build immutable signed/digest-addressed images once, promote the same artifact through staging, verify health/smoke/backup readiness, then controlled deployment with recorded release owner and rollback criteria.

The CI runner vendor is not architecturally selected; workflows must run without one vendor's proprietary runtime. Parallelize independent app checks, include all consumers of changed contracts. A fresh install is not a sufficient integration test. These are future gates, not checks executed on nonexistent apps in this phase.

Rollout order: expand database/contract, deploy compatible API/workers, deploy frontends, observe, contract only after old consumers/jobs retire. Drain requests/jobs with termination grace periods; tolerate overlap and duplicate jobs. Static assets retain previous hashed versions for in-flight browsers. Storefront replicas share the same release/build identity; the no-mutable-cache baseline avoids a distributed ISR cache requirement. Later shared caching requires explicit tag/version coordination, not a local in-memory map. [Next self-hosting](https://nextjs.org/docs/app/guides/self-hosting).

Rollback application images only if schema/contracts remain compatible. Roll forward data fixes when rollback would destroy new records; restore into an isolated environment and reconcile before a production switch. Do not roll a live database back in time without accounting for provider payments after the restore point.

## Backup and recovery

Require encrypted PostgreSQL base backups plus continuous WAL archiving/PITR to a separate failure domain with controlled retention and monitored completion. Replication is availability support, not a backup. Back up object originals, metadata manifests, key/config references, signed release/migration artifacts and nonsecret deployment config; secret recovery uses the protected secret-store recovery procedure. Derivatives/Search can rebuild; financial/audit/customer records cannot be regenerated from cache.

**Recommendation for owner review, not commitment:** target database RPO no worse than 15 minutes and service RTO no worse than 4 hours initially, with retained daily restore points and periodic full restore rehearsals. Confirm financial/operational tolerance, storage budget and geography before approving numbers or retention duration. Exact WAL archive cadence, redundancy and alert thresholds must be designed to meet the approved targets and tested; this document does not claim they have been achieved.

Restore rehearsal checks row/constraint consistency, orders/payment attempt uniqueness, stock/reservation reconciliation, route/media reference integrity, decryption/key access and job replay safety. Restore disables live sends/payment initiation by default, establishes the restore watermark, queries provider outcomes since that point, reconciles uncertain transactions, then releases workers. Verify object versions match metadata and identify unrecoverable originals. Maintain runbooks for DB corruption, storage loss, leaked credentials, region/international-link outage and failed migration. Record measured RPO/RTO results and unresolved losses.

## Scaling boundaries

Scale stateless Storefront/API horizontally with external sessions/state, aggregate DB pool budgets and per-origin limits. Admin assets scale at CDN/ingress. Workers scale with leased jobs, bounded media CPU and per-provider limits. PostgreSQL scales first through indexes/query tuning/pool control, then hardware and justified read replicas for noncritical lag-tolerant views; partition only after evidence. No sharding at MVP.

Search indexing, media processing and notifications are possible extraction candidates once measured load, independent availability or team release requirements justify it. Extract through existing ports/outbox contracts and preserve owner data semantics. Pricing, order/payment/inventory correctness stays in local transactions until a documented requirement justifies distributed compensation complexity. Seller count and stock-source answers may alter detailed keys/scopes; they do not alone prove microservices are necessary.

No production topology, containers, CI configuration, monitoring or backups were created in this phase. [Docker 29 release evidence](https://docs.docker.com/engine/release-notes/29/) supports the portable engine baseline; OS image/provider patch details require deployment-time verification.
