# Daromarket agent instructions

## Project Quality

**Current Git/release workflow (owner-approved 2026-10-16):** Follow [Git and local-preview workflow](docs/operations/git-workflow.md) for every future change. Develop on a dedicated feature/fix branch and worktree, update it by safe rebase onto the current integration baseline when appropriate, rerun impacted tests, fast-forward merge into the **local** `main` worktree at `D:\\Daromarket\\main`, push **that local `main`** to GitHub, and separately build/restart/verify the localhost preview before deleting the completed clean worktree. Never commit directly on `main`, push `HEAD:main` from a feature worktree, force-push `main`, or delete existing unmerged worktrees. Preserve running services and provider-disable settings during preview refresh. This supersedes historical branch/push instructions below.

This is a production-grade commerce platform, not a prototype. Inspect existing files and approved decisions before changing anything. Preserve useful content and existing behavior; prefer small, reviewable changes. This repository concerns Daromarket commerce, not a clinic or therapy booking platform.

## Current phase

Rechecked: 2026-10-04. Recovery fix `2251605` is published to `origin/main`; this update records its completed push. Shared SKU mutations now reconcile from the server after any failed response without automatically replaying a potentially committed mutation. Preserve the last confirmed cart if recovery also fails. See the dated completion recheck in the review report; full experiment assignment/exposure remains incomplete.

Updated: 2026-10-03. The active follow-up is [review correctness, privacy and performance hardening](docs/implementation/review-followup-2026-10-03.md), reconciled with main's newer Cart/PLP/Admin work. Implementation merge `05e6dea` was pushed to `origin/main`; this instruction update follows publication. The complete Linux `pnpm check` passed on 2026-10-03, including pinned Chromium E2E; preserve its scope and platform limitations. Read its validation status and [current product backlog](docs/product/storefront-backlog.md); the Phase 45 paragraph below is historical context, not the latest repository boundary.

Preserve these review invariants: Cart/Checkout/Order use Promotion's effective net line price and invalidate changed campaign fingerprints; do not subtract the same line discount twice. A converted cart must allow owner-scoped successful-order replay and safely rotate for the next cart, while new mutations remain active-cart-only. Do not reintroduce raw search terms, query strings or unrestricted analytics properties. Operations list SQL must remain bounded independently of page size. Reuse the existing shared Cart state and ignore stale reads after mutations. `DARO_STOREFRONT_CART_QUANTITY_CONTROLS` is a server-validated presentation toggle, not an authorization mechanism or an active experiment. Historical analytics retention, full experiment assignment/exposure and production launch remain explicitly limited in the follow-up record.

Historical context recorded 2026-10-02: the then-latest implementation record was [Phase 45 — Admin UI Modernization](docs/implementation/phase-45-admin-ui-modernization.md), marked **implemented** on its feature branch, not evidence of a production rollout or blanket acceptance of all earlier phases. Read [project status](docs/project-status.md) and the task-specific implementation/validation records before making changes. Historical phase summaries below describe their original scope; their “next phase” instructions and deferred-feature lists do not describe today's repository.

The repository now includes Admin merchandising and operational workspaces, Storefront discovery, [Cart/Checkout](docs/implementation/phase-31-cart-checkout-domain.md), [Order/inventory reservations](docs/implementation/phase-32-order-inventory-reservation.md), [provider-neutral Payment](docs/implementation/phase-33-payment-state-machine.md), [cancellation/refund](docs/implementation/phase-34-cancellation-refund.md), [customer OTP/accounts](docs/implementation/phase-35-customer-auth-account.md), [shipping](docs/implementation/phase-36-shipping-delivery-model.md), and [supported SEO migration mappings](docs/implementation/phase-42-seo-migration-cutover.md). Preserve these existing capabilities; do not treat them as unimplemented because of an older phase gate. Existing code is not authorization for new scope, policy decisions, real payment capture or deployment.

**Production launch remains blocked.** The [launch blocker registry](docs/deployment/launch-blockers.json) currently contains eight open Class-D business/operational gates. Phase 43/44 preflight PASS means static checks passed, not that those gates closed. Concrete PSP integration, production credentials/provider configuration, real migration/cutover and operational evidence remain separate requirements. New feature phases and production actions require task authorization; do not start a supposed “next phase” automatically.

Validation claims must retain their date, scope and limitations. [Phase 41](docs/implementation/phase-41-full-commerce-e2e.md) records local browser E2E using an explicit installed-Chrome override; [Phase 42](docs/implementation/phase-42-seo-migration-cutover.md) records Storefront test-harness errors. Do not turn targeted build/integration PASS or later static preflight PASS into a claim that every current suite passes. Manual accessibility/device coverage and human visual approval must be supported by their own evidence. Review recommendations are proposals, not approved architecture or verified fixes.

## Historical phase records (through 06D)

Phase 06D is **Complete (PASS)** under the approved [Product Discovery contract](docs/product/product-discovery-contract.md) and separately authorized implementation. See [implementation](docs/implementation/phase-06d-product-discovery.md) and [validation](docs/testing/phase-06d-validation.md). One server-compatible generated-DTO ProductCard, exact app-local IRR→Toman presentation boundary and bounded Category integration are implemented and validated; no new dependencies/backend/API/database/Admin ownership, clientification, frontend ranking or merchandising semantics. Use `python scripts/validate-phase06d.py` for the phase scope gate. Manual AT/device/cross-engine/400% zoom and pixel-baseline approval remain explicit limitations. Next is **06E — Production PLP** only after separate authorization; do not start automatically. Historical 06D.0/06C records below remain evidence for their original times.

Phase 06C is **Complete — supported Shell subset accepted (PASS)** through Phase 06C.1 [scope acceptance](docs/implementation/phase-06c-storefront-shell.md#accepted-supported-subset) and [closure validation](docs/testing/phase-06c-validation.md#phase-06c1-scope-closure). Home and the authoritative API-backed category directory are the approved V1 persistent navigation. Search, curated category navigation, Cart, Account, mobile bottom navigation and expanded verified Footer content are future gated/deferred capabilities, not 06C completion failures. The original PARTIAL report/runtime evidence remains preserved. Use `python scripts/validate-phase06c.py` for this scope; no runtime retest is required for unchanged code. No commits were created. At 06C closure time the next planning gate was **06D.0**; that instruction is preserved as historical evidence and has since been satisfied through 06D. The Phase 06B paragraph below is preserved history.

Phase 06B is Complete (PASS) under its [preserved brief](docs/implementation/phase-06b-request.original.txt). Storefront-local foundations and scoped evidence are in [implementation](docs/implementation/phase-06b-ui-foundation.md) and [validation](docs/testing/phase-06b-validation.md). Next is 06C Storefront Shell, requiring new authorization. Use `python scripts/validate-phase06b.py` for this foundation change scope; historical validators retain their original baselines. No new dependencies/client boundaries, final pages or commerce functionality are authorized by completion. The preceding-phase records below remain authoritative history.

Read and update [project status](docs/project-status.md). The [preserved Phase 05 brief](references/external/phase-05-request.original.txt) authorizes the first Product vertical slice; see [validation](docs/testing/phase-05-validation.md) and [operations](docs/implementation/phase-05-operations.md). Phase 04 remains Complete (PASS) as historical [foundation validation](docs/testing/phase-04-validation.md). Phase 03/03.5 and the original 20 ADRs remain approved inputs. Preserve discovery/source/design bytes and existing uncommitted documentation. Phase 06A.2 authorizes canonical design documentation only; [current specification](docs/design/canonical-design-principles.md) and [revalidation](docs/testing/phase-06a-validation.md#phase-06a2-revalidation) govern the handoff. Do not expand into Cart, Checkout, Payment, customer accounts, marketplace or runtime visual implementation without new authorization.

## Current tooling and validation

Use Node 24.21.0 and pnpm 12.3.4, exact package pins and the frozen lockfile. Verify the active versions before runtime checks; report a mismatch rather than bypassing version guards or claiming validation under the pinned toolchain. See [compatibility](docs/implementation/technology-compatibility.md) and [supporting tooling ADR](docs/decisions/0021-foundation-tooling.md). Do not silently upgrade TypeScript 6.0.3 or bypass peer/declaration errors. The two narrow peer/Fastify selectors in pnpm-workspace.yaml are evidence-backed exceptions; no global warning suppression.

The only application roots are apps/api, apps/storefront and apps/admin. Worker is apps/api's second entrypoint and identical artifact. Shared packages are api-contracts, api-client and tooling, with [enforced import boundaries](docs/architecture/module-boundaries.md). Validate environment variables only at configuration/entrypoint boundaries. UI receives public configuration only. Production secrets must never be copied into images or UI build variables.

Run pnpm install --frozen-lockfile, pnpm env:init (once), pnpm infra:up, pnpm db:prepare and pnpm db:migrate for a new local setup. Runtime and migration credentials are separate; isolated test database guards must remain fail-closed. Never delete local data volumes or regenerate existing credentials automatically. No empty application migration baseline. Run pnpm lint, pnpm typecheck, pnpm test, pnpm test:integration, pnpm build, pnpm test:e2e, pnpm format:check and pnpm audit after relevant changes; the complete contract is pnpm check. Missing workspaces/tests/dependencies must fail. Browser prerequisites and production start commands are in README.

Old documentation validators retain their historical phase/change scopes and must not be repurposed as evergreen CI gates. Use `python scripts/validate-repository.py` for current repository integrity (documentation links/fences, workspace roots, API namespace and `git diff --check`); use the relevant phase validator only for that historical change scope. The historical Phase04/Phase05 validators remain unchanged. The complete spike was removed and clean Windows/Linux installation plus all required gates passed. Preserve that evidence. The Phase05 task permits temporary functional Persian/RTL UI. Final PNG/Figma remain unavailable; the recovered canonical specification now supplies Storefront design direction without claiming historical pixel approval. Any next phase requires its own authorization.

## First-party ownership

Daromarket owns its backend, business logic, commerce data, APIs, and Admin/Backoffice. Do not introduce an off-the-shelf commerce/CMS platform as the system of record or authoritative administration platform.

This excludes Shopify, WooCommerce, Magento, Adobe Commerce, Medusa, Saleor, Strapi, Directus, Payload CMS, Sanity, Contentful, and comparable products in that role. See the [approved ownership constraint](docs/decisions/0001-first-party-ownership.md).

## Design

Approved design references are the visual source of truth. Do not casually redesign approved UI. Follow the [source-of-truth policy](docs/design/source-of-truth.md), maintain the [manifest](docs/design/design-manifest.md) and [coverage](docs/design/coverage.md), and preserve original design bytes and filename traceability. Never fabricate missing design sources or claim unverified approval. Keep Admin design coverage separate from Storefront coverage.

## Canonical design specification

Use [canonical principles/index](docs/design/canonical-design-principles.md), [tokens](docs/design/canonical-design-tokens.md), [component spec](docs/design/canonical-component-spec.md) and linked page/RTL/accessibility/SEO contracts. The [recovered source](references/design/spec/daromarket-redesign-project-definition.md) is Approved / Recovered Product & UX Design Specification within the current request, not a final visual mockup. Preserve both it and the original DOCX bytes.

Current approved Phase 02?05 architecture/ADRs override domain/API contracts, then validated runtime behavior, then recovered UX/UI, dated site evidence and new recommendations in that order of conflict resolution. Obsolete historical stack recommendations never authorize Medusa/Payload/Vendure, a CMS/commerce replacement, Redis/OpenSearch or alternate app/package roots. Record exclusions in [design conflicts](docs/design/design-conflicts.md).

Distinguish **Recovered Requirement** / actual **Recovered Exact Value** from every new token **Recommendation**. Never promote approximate colors, geometry or breakpoints to historical approval. Future approved screens may supersede presentation through the [design decision record](docs/decisions/design/0001-canonical-recovered-specification.md); first implementation screenshots are reviewed baselines, not recovered pixel evidence. Admin visual coverage stays separate.

## Architecture

Follow the [Phase 02 baseline](docs/architecture/technology-stack.md), [ADRs](docs/decisions/README.md), and [fitness rules](docs/architecture/fitness-rules.md). The subsequent architectural review approved the core and required documentation/contract hardening. Preserve these choices; unresolved business rules, final designs and exact version pins are not thereby approved. Reopen consequential choices only with new contradictory evidence and an updated ADR.

- Use independently deployable Storefront, Admin and API in a pnpm monorepo. API/worker share one modular backend artifact; no speculative microservices.
- Storefront and Admin call versioned REST/OpenAPI contracts, never database/domain internals. Keep module ownership and acyclic imports; coordinate atomic work through owner application interfaces on one transaction.
- PostgreSQL owns commerce truth; Search/cache/analytics are projections. Price/stock/publication are distinct. DC35-01/05/06/07 fixes single merchant (no Seller abstraction), SKU+StockLocation stock with one active logical location, DB authority, canonical exact IRR and centralized TOMAN conversion; round once HALF_UP to10 IRR at the documented consumer-price boundary.
- Calculate prices on the backend; preserve Order snapshots; inventory mutations require atomic explicit operations. Payment returns require trusted server verification, idempotency and reconciliation.
- Use PostgreSQL Persian search and jobs/outbox at MVP; no Redis or separate search cluster without evidence. Cache immutable assets only across requests; mutable offers/UI/metadata/JSON-LD share one current response snapshot.
- Every mutation requiring durable asynchronous follow-up inserts OutboxEvent on the same PostgreSQL transaction/connection. After commit, outbox relay → pg-boss → idempotent consumer; queue send alone is not the outbox. Preserve unfinished deliveries and replay-safe deduplication.
- Search owns a versioned Persian retrieval projection and candidate IDs; authoritative commerce reads supply displayed facts and commercial filters/counts. Any async discovery requires an explicit lag budget/breach contract; it never authorizes stale price or purchasable inventory.
- Separate staff/customer session realms. Enforce capabilities/resource ownership server-side and append redacted audit with important Admin changes.
- Store media bytes in S3-compatible storage, metadata in PostgreSQL; quarantine/validate uploads before publication. UTC instants and explicit Jalali boundaries are mandatory.
- Phase 03 must freeze the Admin cookie/session/CSRF/CORS/Origin/revocation/RBAC/audit contract and media partial-failure/deletion/reassignment guards before dependent implementation. Unanswered rules require a question, safe abstraction and deadline; nullable/deferred designs need explicit justification.
- Phase 02 selects supported version families. Keep TypeScript 6.x until the documented 7.1+ API/ecosystem/no-regression gate passes. Phase 04 Bootstrap must execute the [compatibility matrix](docs/architecture/technology-stack.md#mandatory-phase-04-compatibility-matrix) and commit accepted exact pins in the lockfile before feature work; never silently use latest. Use reviewed migrations, never automatic destructive schema sync.

Approved final PNG/Figma remain unavailable. The canonical Phase 06A.2 specification removes that source blocker for a separately authorized Storefront Design System phase; pixel matching is not claimed and Admin final visual design remains a separate gate. Preserve the historical [Phase 02 question impacts](docs/architecture/open-question-impact.md) and [Phase 03 input](docs/architecture/phase-03-input.md); use Phase 03.5 approved decisions/current dispositions for superseded business gates. Never silently answer remaining Unknowns.

Phase 03 detailed decisions D03-01 through D03-12 stay within these approved ADRs. Product/SKU/Pricing/Inventory remain separate owners. Global stable SKU code and exact variant signatures, product-publish-v1 without positive stock/Brand/custom SEO requirement, explicit SaleEligibilityStatus and40 server capabilities/configurable templates are now approved detailed contracts. Tax/reservation/Payment and production legal policy remain scoped deferred gates. Read the [23 current question dispositions](docs/requirements/open-questions.md#phase-035-disposition), [vertical slice](docs/implementation/product-vertical-slice.md) and [Phase 03 validation](docs/testing/phase-03-validation.md) before dependent work. The Phase 03/03.5 validator and evidence retain their historical scopes. Phase 04 runtime work is separately authorized by its preserved brief; foundation readiness does not authorize feature implementation.

## Domains

Future architecture must explicitly consider:

- Catalog
- Product
- SKU/Variant
- Category
- Brand
- Search
- Pricing
- Inventory
- Promotion
- Cart
- Checkout
- Order
- Payment
- Customer
- Authentication
- Content
- Admin
- Analytics

## SEO

SEO is an architectural requirement. Existing valuable URLs must not be changed casually. Document observed URL behavior and migration requirements before proposing changes.

## Performance

Core Web Vitals and application performance are first-class requirements. Define and validate measurable requirements during the appropriate phase.

## Security

Consider authentication, authorization, RBAC, input validation, rate limiting, and auditability throughout implementation. Keep Admin privileges separate from customer flows and enforce least privilege. Never commit credentials or log sensitive authentication, personal, or payment data. Use local secret configuration; do not invent stack-specific environment variables before technology selection. Do not implement real payment capture without explicit authorization.

## No Mock Production Architecture

Mock data may eventually exist only in controlled development/test fixtures. Production behavior must not depend on fake product arrays or fake APIs. Do not create mock commerce implementation during repository preparation.

## Change discipline

Run the smallest test scope that reliably validates the change. Run the full validation suite only at defined phase gates or for high-risk cross-cutting changes. For Phase 06A.2 canonical specification use `python scripts/validate-phase06a2.py`; the original `validate-phase06a.py` and older phase validators retain their historical source/commit/change scopes and are not current revalidation commands. Runtime suites are not required for unchanged runtime code.

Before consequential architectural changes, check existing project decisions, document the reason, and document trade-offs. Preserve source assets, avoid destructive data changes, and do not configure remotes without authorization.

Distinguish Confirmed, Observed, Inferred, and Unknown information. Use approved decisions, approved final visual designs, documented business requirements, observed existing-site behavior, then explicit assumptions as the source hierarchy.

After changes, report files modified, relevant verification, assumptions, and risks. Run checks appropriate to the change; documentation-only work does not require installing an application toolchain. Keep documentation links valid and project status current.

<!-- graphify-rules-start (managed by `graphify init`) -->

## Use Graphify before grep

This repository is indexed by Graphify: a code graph over its call, dependency, and test structure, exposed through a connected Graphify MCP server. Before reaching for grep or reading files, use the Graphify tools your MCP client lists (their exact names and descriptions are in the server's tool list) for what the graph knows and a text search does not:

- find where a symbol, function, or class is defined (instead of grepping for it)
- understand how something works, or where a behavior is handled
- find who calls a function, or what it calls
- see what a change affects (its blast radius) and which tests cover it
- map a file's dependencies and dependents

Fall back to grep or file reads only for what the graph does not model: literal string or comment matches, non-indexed files, or reading a file you have already located. If no Graphify tools are listed, check the MCP server connection.
<!-- graphify-rules-end -->
