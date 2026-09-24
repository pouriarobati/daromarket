# Phase 05 implementation and operations

Authority: [preserved Phase 05 brief](../../references/external/phase-05-request.original.txt), [approved slice](product-vertical-slice.md), and [Phase 03.5 decisions](../requirements/phase-03-5-decision-closure.md). This document records implementation details; it does not replace the approved contracts or authorize deployment.

## Reproduce locally

Use Node **24.21.0**, pnpm **12.3.4**, Docker Linux containers, and the unchanged frozen lockfile. From the repository root:

```text
pnpm install --frozen-lockfile
pnpm env:init
pnpm infra:up
pnpm db:prepare
pnpm db:migrate
pnpm provision:references
pnpm build
pnpm dev
```

`env:init` creates `.local/security.env` once, alongside the existing separate infrastructure profiles. Repeated initialization preserves keys, passwords and volumes. Reference provisioning is idempotent and creates only capability/role references, authorization revision, taxonomy structure, the public route namespace, IRR policy, one logical stock location and an active search generation. It never creates a staff account or a Product. Existing configured role templates are not reset.

Use **http://localhost:4173** for staff login and **http://localhost:3000** for Storefront. The exact local Admin Origin is significant. Secure cookies use the browser's localhost development exception; production configuration requires HTTPS. `/foundation` preserves the old technical screens. The API runs on port 3100 and the worker's private health listener on 3101. The worker must run for image processing and abandoned-upload cleanup.

`pnpm check` runs all contract, lint, type, unit, database, build, browser, formatting and audit gates. `python scripts/validate-phase05.py` checks protected source bytes, Git filtering, documentation links and scope. The historical Phase 04 validator deliberately still rejects commerce features; use the new validator for this authorized phase.

The native Windows Chromium CDN download was unavailable during validation. The documented pinned Linux validation target supplies the exact Playwright browser without changing dependencies:

```powershell
docker build -f infrastructure/Dockerfile --target validation -t daromarket-phase05-validation .
docker run --rm --network daromarket-foundation_default --mount "type=bind,source=$PWD/.local,target=/workspace/.local,readonly" daromarket-phase05-validation
```

Integration and E2E fixtures fail closed outside `daromarket_test` with the approved test roles/hosts. They create random, isolated records through real owner commands or HTTP, never production startup fixtures. Failure tests deliberately manipulate only their own test leases/session clocks. The browser commerce flow requires no manual SQL edits. Hosted CI is configured but has not been executed in this session.

## Deliberate staff provisioning

After reference provisioning, a trusted operator prepares a private JSON file outside tracked source. On Unix it must be owned by the current user with mode 0600. On Windows the ACL must not grant Everyone, Authenticated Users or the local Users group access. Symlinks and files over 16 KiB are rejected. Never put the file contents on the command line or in logs.

The input fields are `identifier`, `displayName`, `password` (12–1024 characters), `totpSeedBase64` (at least 20 random bytes), `enrollmentCode` (a real current six-digit TOTP from the enrolled authenticator), `roles`, `additionalCapabilities`, `grantScope`, and an operational `reason`. Select role codes and exact capability IDs from [permissions](../security/admin-permissions.md); publication is never automatically granted by a normal content role. Use empty arrays where no extra grants are intended. The seed must be enrolled in the operator's authenticator through a protected out-of-band channel. The provisioning command verifies the code and consumes its counter; wait for the next 30-second code before first login.

For local development only, `DARO_DEV_DISABLE_STAFF_TOTP=true` may be used when `DARO_ENV=development` and the Admin origin is localhost/127.0.0.1. In that mode provisioning does not require TOTP input and the resulting local session records `proofStrength=password`. The configuration loader rejects this bypass outside local development; production/test keep TOTP mandatory.

```text
pnpm provision:staff --input-file <private-operator-file>
```

The same backend artifact provides `node dist/provision.js staff --input-file <private-file>` with explicitly supplied production runtime configuration. There is no unauthenticated bootstrap endpoint, default account, secret printing or automatic production provisioning. Protect and dispose of the temporary input using the organization's secret-handling process.

To revoke a staff member, provide a private file containing `principalId` and `reason`, then run `pnpm provision:disable-staff --input-file <private-file>`. This locks the authorization revision, disables the principal and Admin record, revokes all sessions and appends an audit entry in one transaction. General staff administration and MFA recovery UI are later work; no weaker fallback is supplied.

## Runtime boundaries and configuration

API/worker require two distinct 32-byte secrets (`DARO_IDENTITY_LOOKUP_KEY`, `DARO_IDENTITY_ENCRYPTION_KEY`) encoded as 64 lowercase hex characters, plus `DARO_IDENTITY_KEY_VERSION`. Exact public values are `DARO_ADMIN_ORIGIN`, `DARO_PUBLIC_ORIGIN`, and `DARO_MEDIA_ORIGIN`. See [API names](../../apps/api/.env.example). Storefront receives only API/public origins; browser code receives no secret or storage credential. Local keys are not production key management. Rotation needs a reviewed multi-version re-encryption/lookup plan; replacing keys in place would invalidate sessions and identifier lookup.

Password verification uses Node's pinned Argon2id profile (64 MiB, three passes, parallelism four); production/test RFC 6238 TOTP has replay protection. The explicit localhost development bypass described above is not a production authentication mode. Opaque session/preauth tokens are stored as scoped HMACs; identifiers and MFA seeds use authenticated encryption. Staff cookies are `__Host-` Secure, HttpOnly, SameSite=Strict, path `/`; no Domain. Sessions have an eight-hour absolute and twenty-minute idle bound. Preauth is fifteen minutes, challenges five minutes/five attempts. PostgreSQL rate limits work across API processes. Authenticated mutations recheck current grants before replaying idempotent results, then enforce CSRF and exact Origin. Lost/consumed login context requires fresh authentication; cookie issuance is not replayed into another browser context.

Production TLS terminates at an explicitly configured ingress. The Admin first-party server proxies only the Admin API, technical health, and GET sanitized media derivatives to the configured API origin. It buffers at most 10 MiB of request data, forwards browser Origin/CSRF/cookies, and never trusts arbitrary forwarding headers. Without a trusted, separately rate-limited ingress, requests through this proxy share the backend network-rate budget; per-identifier protection still applies. Do not expose direct backend ports publicly without the intended ingress policy.

Storefront's standalone Next renderer listens privately on port 3002 behind the first-party gateway on 3000. The gateway bounds rendering to 20 seconds/8 MiB and commits response headers only after rendering completes, returning a real no-store 503 on API/render failure. This prevents streamed soft errors and stale commerce fallbacks. Docker and local startup use the same adapter. Mutable HTML/API responses are no-store; immutable hashed build assets and sanitized versioned image derivatives can be cached. No cross-request cache supplies Product price/stock/metadata/JSON-LD. One request-local React cache shares the current backend DTO between body and metadata.

## Contract refinements and limits

The canonical OpenAPI is [openapi.json](../../packages/api-contracts/openapi.json). Its generator also derives the transport route map; generated files must not be hand edited. Additive reference discovery operations expose the active money policy, stock locations, route namespace and owner route. They prevent hardcoded IDs or database access from UI. A bounded, authenticated raw-image PUT exposes the approved secure upload fallback without giving the browser S3 credentials. All mutations still use generated JSON contracts except that documented binary transport.

The first slice accepts a simple Product with one stable globally unique SKU and the empty option signature; duplicate signatures are database constrained. Nonempty attributes/options/variant axes fail explicitly until their configuration is authorized. The four unused attribute structures initially introduced in this unreleased slice are removed by migration 0005 only if empty; it refuses to remove records. Advanced variants and their UX are not claimed. Current price replacement is implemented; future scheduling still returns `PolicyUnresolved` under Q-PRI-02.

Product, Brand and Category discovery and price/inventory/audit/job histories use signed, expiring, principal/operation/resource/filter-bound keyset cursors. Product-contained SKU/media representations are complete and bounded to 100; an overlarge aggregate fails instead of silently omitting children. Public category pages use authoritative IDs, totals and bounded bulk hydration, including zero-stock products. Search owns only versioned Persian retrieval documents; it has no price or stock authority. Normal publication/content updates refresh the active projection synchronously, so this slice introduces no asynchronous discovery lag. Rebuild/cutover operation and full Search UI are not implemented; generation and dirty-key guards preserve the approved continuation contract.

Publication requires `product-publish-v1`, allowed lifecycle, a nonblank title, active category membership and primary category, a unique route, an enabled SKU with current positive price, and a ready primary Product image. It does not require positive inventory, a Brand, custom SEO, approved sale eligibility or calculated tax. Restricted/pending/rejected eligibility is an explicit informational-publication warning. Pricing stays canonical exact IRR, Toman is converted centrally, and the consumer base-price boundary rounds once HALF_UP to 10 IRR. `consumerPayable` remains null and no `Offer` JSON-LD is fabricated.

## Durable work and recovery

An owner mutation, audit, immutable `OutboxEvent`, and any required delivery rows commit on one PostgreSQL transaction/connection. Publication also commits lifecycle and active Search projection there. Required asynchronous consumers in this slice are `media.processor`, `media.cleanup` and `media.failure`; synchronous Catalog events remain durably recorded without invented no-op jobs. Relay claims use SKIP LOCKED and a 60-second token fence, enqueue after commit into real pg-boss, and reclaim expired claims. Consumer receipts and database effects commit together. Twenty-second heartbeat renewal covers long work. Twelve attempts, bounded exponential delay/jitter and dead-letter state preserve unfinished work; no scheduled purge deletes history.

Upload intents are principal bound, expire after fifteen minutes, and use a short write lease to coordinate external PUT with retirement. Private immutable source keys are pinned by digest; finalize independently reads and verifies size, MIME/signature and SHA-256 before quarantine. Sharp bounds pixels, dimensions, frames and execution, strips metadata and re-encodes WebP plus source-format fallback without upscale. A staged-key registry precedes external derivative writes; only a fenced successful manifest is public. SVG and active content are not accepted. Retirement checks Product references, retention holds and active write/processing leases under the asset lock; deletion uses owned keys and confirms absence with HEAD before marking deleted.

Operators with the approved capabilities can list safe job state and replay/resolve dead letters through the Admin API, with If-Match, reason, audit and receipt checks. Retry retains immutable payload; invalid source bytes must be replaced through a new upload rather than overwritten. The worker sweeps abandoned uploads and recovers pending/expired deliveries on restart. Event/delivery/request IDs, redacted error codes, outbox attempt counters and age histograms provide correlation without raw payloads or credentials. Production alert thresholds, legal retention, backup/RPO/RTO and key rotation remain deployment decisions, not achievements of local tests.

## Migration discipline

Five ordered application migrations run explicitly with the separate migration role; startup never migrates. They add identity/infrastructure, Catalog/media/SEO/Search, Pricing/Inventory and append-only grants, media write fencing, then the empty-only scope cleanup and browse indexes. `db:prepare` never regrants update/delete over append-only application history. Runtime DDL is denied. Roll forward with reviewed corrective migrations; there is no destructive downgrade/reset command. Back up and rehearse against a production-like copy before any later deployment.

The migration validator creates a random, validated schema only inside the guarded test database, migrates from zero to a partial version and then latest, repeats as a no-op, checks history grants, provisions references and boots the real HTTP application with the runtime role and empty catalog. Its finally block removes only that newly created isolated namespace. Existing development/test records, volumes and credentials are preserved.

Scale guards: ordinary Brand/taxonomy changes affecting over 100 published Products fail with an explicit conflict before committing; a future bulk operation needs a reviewed projection strategy. Navigation fails closed beyond 200 active categories. Admin list owner hydration is bounded but still uses per-row reads. These are operating limits of this slice, not claims of unlimited catalog scale.
