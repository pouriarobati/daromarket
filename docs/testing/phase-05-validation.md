# Phase 05 validation

Overall status: **PASS — Phase 05 Complete**. Updated 2026-09-14. The final combined `pnpm check` exited 0, including all runtime, migration, browser, formatting and audit stages. The separate checkout preservation/documentation gate is recorded below. This is implementation acceptance, not production deployment or final design approval.

Authority: [original request](../../references/external/phase-05-request.original.txt). Branch: `phase/05-product-vertical-slice`. No commit, remote change or deployment was made. Scope is the first real Admin → Catalog → Publish → Storefront vertical slice. See [implementation details and operator steps](../implementation/phase-05-operations.md) and [architecture review](architecture-conformance-phase-05.md).

## Schema / Migrations

PASS for applied migrations 0001–0005 on local development/test databases. The final schema retains 51 application tables; migration metadata and existing pg-boss tables are additional technical infrastructure. Runtime cannot execute DDL or mutate immutable audit/price/movement history.

| Migration | Actual responsibility |
| --- | --- |
| 0001_product_slice | Staff identity/MFA/session/rate limits, capability roles/grant scopes, audit, idempotency, Outbox events/deliveries/receipts |
| 0002_catalog_media | Product/SKU/Brand/Category, lifecycle and eligibility history, media metadata/references, route/SEO/history and Search generations/projection |
| 0003_pricing_inventory_privileges | IRR policy, price timelines/revisions/periods, one active logical stock location, accounts/movements and runtime append-only privileges |
| 0004_media_write_fencing | Upload write lease and durable registry of externally staged derivative objects |
| 0005_simple_slice_scope | Refuses populated advanced-attribute tables, removes only the four unused empty structures, adds actual name/title browse indexes |

Retained tables by owner:

- Identity/Admin: `identity_principal`, `authorization_revision`, `identity_identifier`, `identity_credential`, `identity_mfa_factor`, `identity_preauth`, `identity_challenge`, `identity_session`, `identity_rate_limit`, `admin_user`, `permission`, `admin_role`, `role_permission`, `admin_user_role`, `admin_grant_scope`.
- Durable infrastructure: `audit_log`, `idempotency_record`, `outbox_event`, `outbox_delivery`, `consumer_receipt`.
- Catalog: `brand`, `taxonomy_structure`, `category`, `product`, `product_category`, `product_lifecycle`, `product_sale_eligibility_history`, `sku`, `product_media`.
- Media: `media_asset`, `media_upload_intent`, `media_derivative`, `media_processing_attempt`, `media_cleanup_intent`, `media_retention_hold`, `media_staged_object`.
- SEO/Search: `route_namespace`, `route_claim`, `seo_metadata`, `route_history`, `search_generation`, `search_control`, `search_document`, `search_dirty_key`.
- Pricing/Inventory: `money_unit`, `price_timeline`, `price_revision`, `price_period`, `stock_location`, `inventory_account`, `inventory_movement`.

## Admin Authentication

PASS in the executed integration and real Chromium login. Deliberate staff fixture provisioning verifies enrollment; Argon2id password verification precedes mandatory TOTP. Secure strict staff cookies, opaque hashed sessions, CSRF/Origin and consumed-proof handling are exercised. The final combined checks also passed idle expiry, copied-cookie logout revocation and operational disabling.

## RBAC

PASS: unauthenticated request 401; Product editor cannot change price or publish (403); Pricing operator cannot adjust Inventory (403); authorized staff succeeds. Current authorization runs before idempotent replay. The exact 40-capability catalog is preserved. UI visibility is supplementary to server checks.

## Brand

PASS: real creation, read and discovery through the Admin/API; optional Brand assignment in Product. Update/archive commands use owner validation, capability checks, If-Match and audit. No Brand dependency is added to publication readiness.

## Category

PASS: create, activate, hierarchy/assignment, real category page and breadcrumb; cycle prevention rejects self-parenting. Structure versions and ordered sibling guards apply to moves. Category names/routes remain independently owned.

## Product

PASS: real draft creation/edit, media association, category/Brand assignment, lifecycle and sale-eligibility contract. Drafts are absent publicly. The browser test proves publish, unpublish and republish. No price or inventory column is introduced in Product.

## SKU

PASS: create/enable a simple stable SKU; real integration rejects duplicate global code and duplicate empty option signature at the database boundary. Advanced attributes/options are explicit unsupported configuration, not fabricated values.

## Media

PASS: bounded authenticated source PUT to actual private S3, digest-checked finalize/quarantine, real Sharp processing, ready sanitized manifests, Product attachment/primary and browser image rendering. Recovery checks prove invalid encoded image failure, dead-letter/replay, expired delivery fencing, abandoned upload retirement and confirmed deletion. Referenced or retired images cannot be deleted/reattached incorrectly. The final gate also passed explicit HTTP MIME-mismatch and oversized-authorization assertions.

## Pricing

PASS: current price revision and immutable history, exact IRR authority/Toman input, positive base-price requirement and single HALF_UP rounding boundary. `1234.5` Toman becomes `12350` IRR. Two concurrent changes yield one 200 and one 412; signed history cursor returns distinct revisions. Browser changes to 2500 Toman become 25000 IRR on the next public render. Tax/payable remain unresolved/null.

## Inventory

PASS: real zero-stock account opening, append-only explicit adjustments and `available = on_hand - reserved`. Concurrent adjustment produces one 200/one 412 with no lost update. Negative available stock is constrained. One logical active location; reservation and fulfillment are outside scope.

## SEO

PASS: persisted unique route, custom title/description/indexability, stable route references, alias implementation, fallback metadata and current canonical path. Duplicate Product route is rejected. SSR and browser assertions read actual metadata from the backend. Legacy site migration mappings are not invented.

## Publish Readiness

PASS: blockers include invalid lifecycle/title, missing/invalid active category and primary category, missing route, missing enabled SKU/current positive price, and missing ready primary Product image. Positive stock, Brand, custom SEO, approved sale eligibility and calculated final tax are not blockers. Zero-stock publication is proven.

## Product Publication

PASS for real successful/replayed publication and browser unpublish/republish. Lifecycle, audit, active retrieval projection and owner Outbox event share the same transaction. The final gate also passed injected failure immediately after the publication application command: draft state remained and audit/event/public projection were absent after rollback.

## Audit

PASS: important mutations append redacted actor/action/resource/operation/request evidence in their transaction. Privileged audit search requires purpose and returns safe fields; access is itself audited. Runtime UPDATE/DELETE of append-only history is denied. No raw passwords, seeds or session tokens are emitted by application logging.

## Transactional Outbox

PASS: real PostgreSQL rollback test, successful immutable publication event, idempotent replay with only one publication event, and durable media delivery rows. The final publication-specific rollback assertion passed, strengthening the owner transaction proof. Queue send is outside the owner transaction and is never substituted for the Outbox.

## Outbox Relay

PASS: real pg-boss relay, pending work while worker is stopped, expired lease reclaim, retry and dead-letter handling. Delivery tokens fence stale workers. Unfinished work is retained and can be replayed by authorized operation with reason/audit.

## Idempotent Consumer

PASS: duplicate delivery and effect-before-ack replay preserve exactly one receipt/effect. Media manifest installation and receipt commit together; cleanup verifies absence and marks deletion atomically with its receipt. Heartbeat/retry state is persisted and bounded.

## Storefront PLP

PASS: real category products, images, canonical base price and availability. Zero-stock products remain discoverable. Twenty-read measurements with one versus 24 products show constant SQL statement count, using bulk owner hydration and authoritative totals.

## Storefront PDP

PASS: SSR Product title/content/SKU/image/current price/current availability/breadcrumb. Invalid or unpublished Product is 404. A price/stock change appears on the next request; stopping the API produces a no-store 503 without stale Product content.

## SSR

PASS in actual built Next standalone plus gateway. Metadata is included in initial HTML, request-local data is shared between body and metadata, missing routes send 404, and upstream outage sends 503. No mutable cross-request Product cache or production fake API exists.

## Structured Data

PASS: escaped Product/Breadcrumb JSON-LD is server rendered from current facts; browser/HTML checks reject fabricated `Offer` while final tax/payable is unresolved.

## API Contract Conformance

PASS: canonical OpenAPI generates backend schema/types and transport route map; drift checks, strict compilation and backend request/response validation execute. Admin/Storefront consume generated API types. Duplicate JSON keys and unknown/invalid input fail instead of being silently coerced.

## Unit Tests

PASS: 15 Node unit/tooling/transport/component tests. The executed suites include exact M35 money vectors, Argon2/TOTP/authenticated encryption, Persian/route normalization, image signatures, foundation configuration/security, transport, boundary fixtures, Admin and Storefront technical rendering. No skipped-workspace fallback is allowed. There were no skips or failures in the final run.

## Integration Tests

PASS: seven Node integration tests (including four named subtests) plus the separate clean migration/application-boot runner. The real matrix includes PG/S3 foundation checks, publication rollback, PLP/concurrent-price/history tests, media recovery, authorization, idle expiry and copied-cookie logout. Earlier test-fixture mistakes were corrected without weakening database constraints; the final complete run exited 0.

## Security Tests

PASS for authentication, RBAC, Origin/CSRF, strict JSON, uniqueness, immutable-history, media-reference/recovery and the expanded expiry/logout/MIME/publication-rollback assertions in the final combined gate. This is an application test baseline, not a penetration-test or production deployment certification.

## E2E Vertical Slice

PASS on pinned **Chromium 153.0.8010.12 / Playwright 1.63.0** in Linux. The real Admin provisions a controlled test identity, authenticates password/TOTP, creates Brand/Category/Product/SKU, writes price and zero stock, uploads a PNG to real S3, waits for the real worker/Sharp, chooses primary image, writes SEO and publishes. Browser then checks PDP/PLP/title/image/metadata/availability, changes price and stock, verifies fresh public facts, unpublishes/republishes, and stops the API to assert 503/no stale content. Mobile layout at 390×844 and page-error checks pass. Screenshots are in ignored `test-results`; final visual designs are not claimed.

## Zero-Inventory Behavior

PASS in integration and Chromium. A published zero-stock Product remains on PLP/PDP with unavailable status. Opening the account with zero does not prevent publication. The subsequent adjustment changes current availability without republishing.

## Clean Migration

PASS for zero → partial → latest → repeat no-op and append-only grant verification in a fresh random test namespace. The final combined gate also passed real runtime-role boot, empty public catalog and protected Admin assertions in that fresh namespace. No valuable database is reset or downgraded.

## Clean Install / Build

PASS for frozen Windows/Linux installation and repeated production API/worker, Next standalone and Admin builds. Exact pins and lockfile are unchanged. The final Linux validation image was built from current source; one owner clock import correction is mounted read-only during its full gate and compiled by that gate. Final documentation and source checks run on the Windows checkout.

## CI Configuration

PASS for the inspected configuration and locally executed equivalent commands: Phase 04 workflow now includes Phase 05 schema, integration, domain/worker/browser tests and the new preservation validator. No quality gate is suppressed. Hosted GitHub Actions was not run and no remote was configured.

## Architecture Conformance

PASS; [conformance matrix](architecture-conformance-phase-05.md) maps the actual ownership, deployment, data, security, projection and scope evidence. Public PLP/PDP have constant bounded SQL composition. Admin paged lists still hydrate individual owner rows; this bounded N+1 is documented as remaining performance debt, not claimed absent.

## Design-Scope Compliance

PASS: approved final design sources are still absent, protected design/source bytes are unchanged, and only temporary semantic functional presentation was implemented. Persian/RTL, labeled forms, keyboard focus, associated status/error messages and image alt semantics are present; final design approval and comprehensive accessibility certification are not claimed.

## Phase 06 Readiness

No next phase is automatically authorized. After Phase 05 acceptance, first confirm whether approved designs are available. If available, the logical work is Design System plus production Storefront/Admin UX. If still unavailable, recommend a separately scoped nonvisual Cart/Checkout contract-and-policy milestone; unresolved tax, reservation and eligibility gates must be settled before dependent implementation. No Cart/Checkout/Payment code is added here.

## Performance observations

Local smoke measurements only; not load-tested SLOs. Earlier measured run: PDP P95 **29.9 ms** across 20 reads, at most **17 SQL statements**; PLP P95 **17.6 ms** across 20 reads of 24 products, **22 statements for both 1 and 24 products**. Statements include transaction and rate-limit overhead. Single publish observed **32.1 ms / 45 statements**. Small-image finalize-to-ready including relay/poll observed **1109.4 ms**. Chromium Admin detail navigation to loaded controls observed **57.0 ms**. Host scheduling and tiny fixture images limit extrapolation. Final combined-run observations are recorded under Commands and evidence below.

## Remaining debt and operational gates

- Final approved visual sources, production UX and broader assistive-technology/device review are unavailable/outside scope.
- Admin list hydration is bounded but uses per-row owner reads; batch it when measured catalog scale requires it. Public hydration has a tested constant query budget. Brand/taxonomy changes affecting more than 100 published products fail closed until a reviewed bulk-projection strategy is added; public navigation is bounded to 200 active categories.
- Simple SKU only; configured variants, price scheduling, full Search UI/rebuild operations and general staff/MFA-recovery UI require later scope.
- Retention/legal policy, backup/RPO/RTO, production ingress/rate budgets, secret/key rotation and deployment verification are not locally proven. No production keys or data were provisioned.
- Native Windows Chromium download failed; the frozen Linux browser target was used successfully. Hosted CI has not been run.

## Commands and evidence

The [saved final output](phase-05-check-output.txt) records the exact successful `pnpm check` on the pinned Linux image. Counts are **22 Node tests** (15 unit/tooling/transport/component + seven integration, including nested tests), a separate clean/upgrade/schema-boot runner, and **one real Chromium vertical-slice E2E scenario** with the foundation route checks. No failures/skips; audit reported no known vulnerabilities. Production builds passed for API/worker, Next and Admin.

Executed setup/verification commands: frozen lockfile installation (Windows and clean Linux dependency layer), `env:init`, `infra:up`, `db:prepare`, `db:migrate` (development and test), contract generation/check, `lint`, `typecheck`, `test`, `test:integration`, `build`, `test:e2e`, `format:check`, `audit`, complete `check`, and the independent source/documentation validator. Local commands use the exact Node/pnpm toolchain. The final checkout formatter required only a migration README formatting correction; no runtime change followed the successful gate.

Final combined-run observations: PDP P95 **13.9 ms / max 17 statements**; PLP P95 **15.9 ms / 22 statements** for both 1 and 24 products; publish **39.4 ms / 45 statements**; small-image finalize-to-ready **1065.4 ms**; browser Admin detail **60.4 ms**. The same environment/fixture limits stated above apply.

The final [checkpoint](phase-05-final-checkpoint.json) records accepted runtime/tool versions, source hashes, brief hash, lockfile hash and verification results. `python scripts/validate-phase05.py` and `git diff --check` verify 85 protected inputs, exact Phase 05 brief bytes, Git-filter preservation, documentation links and authorized scope. Historical validators and reports remain unchanged. The expected API-outage error in the E2E log belongs to an intentional 503 test, not a failed gate. Hosted CI was not executed.

## Violations check

No Cart, Checkout, Order, Payment, Marketplace, customer account, production mock Product seed, invented final UI design, dependency major upgrade, remote change, automatic commit or deployment was introduced. Original source/design/approved ADR inputs remain preserved.
