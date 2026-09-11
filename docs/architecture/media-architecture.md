# Product media architecture

Decision: S3-compatible object storage with private originals/quarantine and immutable approved derivatives delivered through a CDN. Admin uploads directly using backend-authorized, short-lived upload intents; bounded backend streaming is the compatibility fallback if the chosen provider cannot enforce upload constraints. Requirements CAT-MEDIA-001, ADMIN-MEDIA-001, NFR-SEC-004, NFR-PERF-001, NFR-REC-001. No storage/CDN vendor is selected.

```mermaid
sequenceDiagram
    participant A as Admin
    participant B as Backend Media module
    participant S as Object storage
    participant D as PostgreSQL
    participant R as Outbox relay
    participant Q as pg-boss
    participant W as Media worker
    participant C as CDN / Storefront
    A->>B: Request upload (authorized capability, size/type intent)
    B->>D: Create scoped expiring upload intent
    B-->>A: Single-key quarantine upload authorization
    A->>S: Upload bytes
    A->>B: Finalize intent
    B->>S: Verify object version, size and digest
    B->>D: COMMIT processing state + OutboxEvent + required Audit
    R->>D: Claim committed event delivery
    R->>Q: Enqueue media event (may repeat)
    Q->>W: Deliver with stable event/source identity
    W->>S: Read pinned object version, validate and decode
    W->>S: Write sanitized immutable derivatives
    W->>D: Ready metadata + derivative manifest
    A->>B: Attach ready asset to product / optional SKU
    C->>S: Deliver published derivative via controlled CDN origin
```

The API controls expected object key, permitted MIME class, byte limits, expiry, environment and staff ownership. Never trust client filenames, Content-Type or a successful upload response. Use random asset IDs plus revision/digest-derived keys; original filename is sanitized metadata, never a path. Presigned URLs are bearer capabilities and may be reusable before expiry. Bind processing to an immutable object version/checksum or server-side copy to a sealed key before decode, so a reused URL cannot replace already-validated content. Do not log signed URLs. [S3 presigned URL behavior](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html).

Recommended initial acceptance limits, **not approved business requirements**: JPEG/PNG/WebP still images, maximum 10 MiB compressed, maximum 40 megapixels decoded and 10,000 pixels on either side. Reject zero dimensions, malformed/truncated images, decompression bombs, excessive metadata, polyglots and disallowed animation; SVG/HTML/executable formats are not product uploads. Finite memory/time/pixel limits apply in the worker even when headers lie. Adjust limits only after catalog-source samples and measured mobile/image quality needs. The selected S3 provider must enforce upload size policy or the backend fallback must stop oversized streams; final verification alone is not a storage-abuse limit.

Use Sharp/libvips in an isolated nonprivileged worker with bounded concurrency, no general outbound URL fetching and a read-only root filesystem. Verify magic bytes and successfully decode; re-encode to sanitized derivatives, orient using EXIF then remove private EXIF/GPS metadata. Originals remain private and restricted; public files are re-encoded allowlisted formats with correct content type and `nosniff`. Keep decoder/security patches current; byte signature alone is insufficient validation. Malware scanning can be added if broader document types enter scope; it does not replace image limits.

PostgreSQL stores asset ID, storage key/version/digest, original sanitized filename, detected MIME, byte size, width/height, derivative dimensions/format/keys, processing state/failure, upload actor/time and lifecycle references. Store product-media relation ordering and primary selection with Catalog ownership; per-relation alt text and optional SKU association can vary by usage. Enforce SKU belongs to product, no duplicate ordering, at most one primary within approved published gallery, and a usable primary/fallback policy before publication. Historical order references cannot disappear through normal media deletion.

Generate a finite width set suitable for cards, PDP and high-density displays (recommended starting widths 320/640/960/1280, no upscaling), WebP plus source-compatible fallback; AVIF may be added after CPU/quality testing. Width values are provisional technical defaults, not design dimensions. Derivative keys contain source digest + transform version; never overwrite a public key. Storefront uses metadata for aspect ratio/srcset/sizes and an allowlisted loader; no request can ask for unlimited arbitrary transforms or remote fetches.

## Metadata, binary ownership and partial failures

**PostgreSQL owns Media metadata/lifecycle; object storage owns binary objects.** There is no atomic transaction across SQL and S3. Upload authorization is issued only after the scoped intent commits. Finalization verifies/pins the object, then atomically records source identity, processing state and OutboxEvent; the [outbox relay](search-cache-jobs.md#background-jobs-and-outbox) dispatches to pg-boss after commit. No direct after-commit queue call is the sole durable processing intent.

Lifecycle categories are initiated → uploaded-unverified → processing → ready or rejected/failed; separate archived → deletion-pending → deleted transitions preserve tombstone/history. Phase 03 defines exact states, actors, transition preconditions, retryable versus terminal errors and expiry. An uploaded object is not ready merely because storage accepted its bytes. Only validated ready assets with an active derivative manifest can be published.

| Partial failure / race | Required recovery and invariant |
| --- | --- |
| Object upload succeeds; finalization DB write fails | Committed upload intent remains retryable until expiry. Finalize idempotently using intent plus pinned source identity; reconciliation verifies the object. If no valid intent/reference survives, quarantine and sweep only after the approved orphan grace/ownership checks |
| DB intent exists; object absent/incomplete | Keep unverified state; bound retries/expiry and report a recoverable error. Never mark ready or claim successful media publication |
| DB processing metadata exists; queue/decoder/storage fails | Committed outbox survives queue failure. Worker retries the same immutable source/transform identity; permanent validation failure becomes rejected, exhausted operational failure is explicit and operator-visible. Existing published replacement remains usable |
| Derivatives written; ready-manifest DB commit fails | Keep unreferenced staging/output objects private; retry using immutable version/digest identities. Activate the complete verified manifest in one guarded DB transaction, then clean surplus objects under the orphan policy |
| Concurrent finalize/worker retry/replacement | Lock/check asset revision and pinned source identity. One authorized revision may activate a manifest; late workers cannot overwrite a newer source or resurrect a retiring/deleted asset |
| Replacement races with deletion or new attachment | All attach/replace and deletion-claim operations use the same asset state/reference guard under a DB lock and deterministic lock order. Replacement activates a ready successor and changes Catalog relations atomically; retirement cannot delete that successor's distinct object versions |
| Orphaned object or expired upload authorization | Inventory reconciliation compares storage object versions against intents, manifests, staging leases and retained references. Listing absence alone is not deletion proof. Enforce a grace period longer than allowed upload/processing leases and approved recovery windows, then claim cleanup durably before deletion |
| Variant-media reassignment | Catalog validates SKU belongs to Product, ready asset state, current relation/asset revisions, order/primary uniqueness and retained references. Swap affected associations in one transaction with Audit and required OutboxEvent; conflicts reject rather than partially reassign |
| Object deletion/purge succeeds but DB acknowledgment fails | Keep deletion-pending claim and retry exact key/version deletion idempotently; confirmed absence is success only for the claimed objects. Mark deleted after required operations finish; retain tombstone and recovery evidence |

Retry processing by immutable source identity. Private staging keys are attempt-scoped; public derivative keys are immutable and must not be overwritten. A late worker can only activate a manifest if its source/revision/state guard still matches. Phase 03 acceptance must inject storage and SQL failures independently and race finalization, attachment, reassignment, replacement, retirement and replay.

Deletion first removes authorized active relations or requires an explicit replacement workflow. Under the shared asset/reference transaction guard, verify active and retained historical references/holds, mark deletion-pending with a versioned cleanup claim, and append Audit/OutboxEvent. Attachment/reassignment must refuse a claimed/retired asset; a standalone reference recheck before S3 deletion is insufficient because another attachment could race it. After commit the worker purges CDN and deletes only the claimed keys/versions under the approved policy, then records completion. Do not hold DB locks across storage calls. A replacement uses a new immutable source identity, never reuses an object key pending deletion. Keep backup versions subject to retention, so neither instant deletion nor indefinite retention is promised. Back up originals and metadata coherently; derivatives are reproducible. Legacy image path preservation remains a migration input.

Compared with DB binary storage or local server disks, object storage separates large bytes from relational backups and allows replica-independent delivery. Costs include CORS/presign compatibility, cross-system recovery and CDN invalidation. Iranian endpoint reachability, browser upload reliability, checksums/versioning/lifecycle behavior and egress cost must be tested before vendor procurement. No public bucket listing, storage credentials in Admin, CMS media authority or production upload endpoint is created here.
