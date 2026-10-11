# Daromarket — Final Cross-Functional Founder Council and Execution Backlog
Date: 2026-10-11
Status: **Decision synthesis / backlog intake approved for planning; NOT implementation or release authorization**
Scope: reconciles the October 9 Founder Design, Page Design, Color Palette, Feature Council and Architecture/Infrastructure discussions, plus the October 11 UI/UX/AX review and repository evidence.

## Authority and evidence
This is a role-based **simulated cross-functional review**, not a meeting with independently contacted human attendees or signed external approvals. Founder/owner decisions already recorded in the repository retain their authority. Observed repository state must not be confused with real staging/production acceptance. No new business policy, provider activation, source-data import, deploy or merge is authorized by this record alone.

References:
- [Canonical Storefront backlog](storefront-backlog.md)
- [Project status](../project-status.md)
- [Owner launch decisions](../deployment/launch-blocker-owner-decisions-2026-10-09.md)
- [2026-10-10 launch closure](../deployment/production-launch-closure-2026-10-10.md)
- [Launch gate registry](../deployment/launch-blockers.json)
- [Design tokens](../design/canonical-design-tokens.md)
- [Design conflict register](../design/design-conflicts.md)
- [Architecture decisions](../decisions/README.md)

## Council roles and decision rights
- Founder / Product Owner: scope, go/no-go and business policy
- Product Lead + Commerce / Fulfillment Lead: journey, catalog, pricing, inventory, shipping and operational policy
- Head of Design + Senior UI/UX + Accessibility Lead: Design System, RTL and interaction acceptance
- Solution Architect + Frontend/API Leads + DBA: architecture, contract and data ownership
- SEO/Growth + Analytics Lead: preservation, search, content and measurement
- SRE/DevOps + Security Lead: infrastructure, resilience, provider isolation, access and observability
- QA/Automation Lead: reproducible quality evidence and end-to-end release gates
These are accountable **roles**, not unverified named assignees.

## Final decisions — do not reopen without ADR or new evidence
| Area | Final decision | Status / constraint |
| --- | --- | --- |
| Architecture | Keep pnpm monorepo: Next.js Storefront, Vite/React Admin, NestJS/Fastify API/Worker, PostgreSQL/Kysely, transactional Outbox/pg-boss | Retain modular monolith; reject microservices, Kubernetes, Kafka/Redis/Elasticsearch without measured need |
| Release | Time-boxed feature freeze; prioritize purchase integrity, discoverability, provider integration and operational readiness | NO-GO until eight Class-D gates and release acceptance are closed |
| Visual identity | Modern Health Commerce, Persian-first RTL, unified semantic Design System and IRANSansXV | Emerald/teal Storefront, neutral surfaces, Navy operational Admin, Amber only promotions/DaroTime; exact palette rollout requires contrast + regression check, not freehand per-page colors |
| Color reconciliation | Preferred visual direction: brand teal #087F6B, on-brand white, darker purchase CTA #047857; existing canonical token #115E59 remains in code until approved migration | **New recommendation relative to documented token**; no unreviewed token or stylesheet overwrite |
| Product Card | Approved direction #4; contain image, out-of-stock overlay, remove comparison price, Toman display, add-to-cart transforms to shared quantity stepper | Preserve IRR canonical values, current commerce authority and existing implemented card scope |
| Search and category | Search-first header UX with Persian normalization, suggestions, deterministic ranking, server-owned facets | Preserve SSR, crawlable category/search destinations; no client-only filter truth |
| PLP | Hybrid load-more/infinite presentation with true page URLs and accessible pagination | Crawlers, no-JS, back/forward and focus states preserved |
| Mobile shell | Accept five-destination RTL bottom nav: Categories, Cart, central circular Daromarket/Home logo, Blog, Account; Search stays in upper shell | **Supersedes Oct 9 early rejection** by later direct owner request and Oct 11 review; do not reintroduce full sticky header; prevent safe-area/focus/CTA collisions |
| QPDP/PDP | QPDP harmonized with ProductCard/PLP, full image, legible price, dynamic-height/scrollable sheet, correct breadcrumbs/brand, more-detail route and shared non-orange purchase control | Do not introduce contradictory status text or hidden descriptions |
| Home | Admin-configurable ordered Banner/Mega Banner, Product Collection and Landing sections; limited cognitive density | Avoid replacing SSR and canonical internal links with client-only content |
| Admin | Left-sidebar, dense table-first operations with consistent forms and reusable components; separate Product Collections, Landings, Banners, DaroTime, Shipping and core operations | Incremental redesign, no card-first replacement of operational tables |
| Checkout/Shipping | One coherent guided checkout, server-authoritative prices/stock/min-cart policy, canonical Province/City selects; Tapin Post and Tipax are Admin-toggleable methods | No frontend-trusted quote/payment result, no city free-text search, no staging calls to production providers |
| Content/SEO migration | Preserve-first existing valuable URLs, direct equivalent redirects only, canonical/noindex policy and migration of legacy Blog text, media and SEO metadata | Blog migration must not overwrite governed content or mark qualified health/legal review as complete |
| Production platform | Single-region HA-lite, >=2 stateless Storefront/API replicas, LB, PostgreSQL PITR, independent backup domain, CDN/object storage, observability and rollback | Actual provider/cost/network/restore/load/alert proof still missing |
| Provider/payment | Zibal authoritative request/verify/callback/idempotency, Kavenegar OTP, NikSMS contact sync, Tapin Post/Tipax; LOCAL payment simulations only in LOCAL | Real external evidence required; simulator is never launch evidence |
| Migration | WooCommerce is the approved source; import all extractable historic Customers/Orders and all in-scope catalog/reviews/media, handle active-order takeover | No duplicate PSP charge or stock deduction; preserve snapshots and crosswalks |

## Conflict resolution and change control
1. **Bottom navigation:** Earlier Founder design council opposed bottom navigation for Search-first simplicity. The later explicit owner-approved five-destination navigation and October 11 UI/UX review take precedence. Search visibility is preserved in the header; actual visual parity and keyboard/mobile acceptance remain open.
2. **Color:** Earlier proposals varied by page (Emerald/Blue/Navy); one semantic Storefront palette + Admin Navy + promotional Amber wins. Existing design tokens are not silently rewritten. Color values above are proposed rollout targets, subject to a recorded contrast/visual approval; there is no claim they have already shipped.
3. **Admin:** Operational table-first hierarchy takes precedence over purely visual card-first concepts; domain-specific navigation stays separate.
4. **Scroll:** Hybrid load more + crawlable pagination resolves infinite-scroll-versus-SEO tension; no client-only URL state.
5. **Infrastructure:** Lean HA-lite and modular monolith take precedence over infrastructure expansion; owners' Oct 9 sale, inventory, fulfillment and migration decisions are binding and not replaced by new feature requests.
6. **Existing implementation:** Storefront SF-BL-001..066 contains 56 implemented and 10 partial/continuous/gated as of the last recorded reconciliation. This document defines acceptance/integration tasks, not 22 claims of missing code or permission to rebuild implemented features.

## Execution backlog (supplemental to SF-BL-001..066)
Status for every row below: **Open for verification/closure**, unless explicitly described as a later improvement. A task is not Done until its evidence and acceptance are attached. Roles are suggested owners; assign real people in the delivery tracker.

| ID | Priority / wave | Responsible roles | Deliverable, dependency and objectively testable acceptance |
| --- | --- | --- | --- |
| FC-01 | P0 / release | QA + Frontend + Design | Verify minimalist D SVG logo and approved five-item mobile navigation on 320/375/390/430 px and desktop; correct active destination, back behavior, RTL order, safe-area, focus, zoom and no occluded Cart/PDP CTA. Preserve concurrent unfinished nav work. Related SF-BL-004/016/024. |
| FC-02 | P0 / release | QA + Commerce FE/BE | Execute seeded Home/Search/Category → PLP → PDP/QPDP → Cart add/stepper → Address → Shipping → Checkout → Payment result → Order/Tracking E2E; cover unavailable SKU, stale Cart, repeated click, duplicate callbacks, reload and failed network. Evidence must name environment/build and authoritative Order result. |
| FC-03 | P0 / release | Payment + Backend + QA + Finance Ops | Exercise Zibal request/HTTPS callback/verify, amount matching in IRR, idempotency, timeout/late capture and refund/compensation with provider-supported staging evidence; simulator stays local-only. Close SF-BL-059 only after approved exception policy and reconciliation runbook. |
| FC-04 | P0 / release | Identity + Integrations + Security + QA | Validate isolated Kavenegar OTP and permitted NikSMS contact sync under local/staging/production secrets; staging must never unintentionally send real customer SMS or write production contacts. Test OTP retry/rate-limit, missing FullName handling, duplicate number and provider failure isolation. Related SF-BL-032/060. |
| FC-05 | P0 / release | Shipping + Fulfillment + QA | Test Tapin Post/Tipax method enable/disable, coverage, mass-based quote, final Checkout totals, booking/labels/tracking and failed-provider paths; Admin services expose approved names/icons/descriptions/cost policies. Attach actual provider evidence and manual returns/damage exception runbook. Q-FUL-02. |
| FC-06 | P0 / release | Data + DBA + Commerce Ops | Close authoritative WooCommerce eight Variable-parent/20-Variation crosswalks; import all extractable Customers/Orders in isolated rehearsal, reconcile 326 finance-review + 427 fulfillment-review Orders and nonstandard statuses; zero repeat PSP captures or Inventory deductions, plus active-shipment handover. Q-INF-02, SF-BL-008. |
| FC-07 | P0 / release | SEO + Content + Data | Inventory all legacy URL classes incl. Product/Category/Brand/Blog/Landing; approve preserve/redirect/retire mappings and direct 301/308; verify staging canonical, structured data, sitemap, noindex, images and internal links; no blanket homepage redirects. Q-SEO-01/02. |
| FC-08 | P0 / release | Content Lead + SEO + CMS + Legal/Qualified Reviewer | Import legacy Blog articles with original text, slugs, publish dates, author attribution where available, inline/featured images, alt text, metadata, taxonomy and redirects; reconcile URL/article/media counts, missing images, broken links and duplicate canonicals. Sensitive health/legal/support changes require Q-CON-01 reviewer approval; no inferred medical claims. |
| FC-09 | P0 / release | Founder + Legal/Commerce + Inventory | Attach sale-eligibility evidence for actual assortment, reconciliation of final SKU onHand-minus-reserved source stock, and reservation expiry/shortage tests. Preserve approved V1 no-lot/FEFO policy and in-store-only sale channels. Q-COM-01, Q-INV-01. |
| FC-10 | P0 / release | SRE + DBA + Security | Provision selected hosting/network/budget to existing HA-lite architecture; demonstrate real PITR+restore, independent backup, 2-replica failure behavior, rollback, secrets separation and incident contact. Target approved SLO Storefront/API 99.9%, Admin 99.5%; RPO <=15 min, RTO <=4 h, PITR >=7d; targets are not evidence of achievement. Q-INF-01. |
| FC-11 | P0 / release | DevOps + QA + Security | Bring actual Linux CI Foundation/Security jobs to green, review RBAC/session/CSRF/validation and secure provider callbacks, verify database ledger/migration replay, production-like E2E and signed go/no-go evidence. No merge/deployment bypass from local PASS. |
| FC-12 | P0 / release | Product + QA + Checkout | Verify Admin-configured minimum Cart amount (default disabled/zero), Toman presentation with canonical IRR, discounted effective-price policy, guest Checkout/address and empty/error/retry states; no duplicate Orders on retries. Reuse implemented Cart/Checkout scope. |
| FC-13 | P0 / launch operations | SRE + Security + Product | Decide retention durations/legal holds/idempotency tombstones and perform dry-run cleanup evidence; demonstrate Worker stall alerts, downstream delivery, reservation-expiry recovery and named on-call response. SF-BL-062/065 and Q-INF-01; never purge protected financial records by assumption. |
| FC-14 | P1 / visual acceptance | Design + Frontend + AX QA | Reconcile semantic palette, approved font IRANSansXV, spacing/typography, 44×44 targets and AA contrast with actual ProductCard, Home, PLP, PDP, QPDP, Checkout and Admin screenshots. Record before/after plus keyboard/200%-zoom/reduced-motion evidence; no page-specific arbitrary hex overrides. |
| FC-15 | P1 / discovery | Product + Search + QA | Validate Persian-normalized search, typo tolerance, suggestions, stock/facet/effective-price sorting, result quality and SEO-preserving hybrid page navigation in browser and representative data. Set ranking formula/signals/weights ONLY from Product-owned input; no fabricated SF-BL-007 weights. |
| FC-16 | P1 / commerce UX | Design + Frontend + QA | Polish design #4 Card, out-of-stock overlay, no comparison price, contain imagery, reliable Cart stepper badge, QPDP brand breadcrumbs/scroll/price consistency and Footer trust without regressing existing implementations; mobile and desktop visual snapshots required. |
| FC-17 | P1 / Admin operations | Admin Lead + Product + QA | Validate left-sidebar IA and independent Product Collections, Landing Rows, Banners, DaroTime, Categories/Subcategories, Brands, Shipping, Shipments, Orders, roles and audit; create/edit/disable/preview/publish/permissions and 404 recovery covered. No broad Admin rewrite. |
| FC-18 | P1 / measurement | Growth + Analytics + QA + SRE | Verify existing Search events, checkout funnel attribution, RUM p75 by page class/device, worker health and release-regression alerts. Obtain representative workloads and budget approval before marking SF-BL-063/064 accepted; local fixtures are not production evidence. |
| FC-19 | P1 / gated source | Product + Content + Shipping | Obtain authoritative Product attributes, approved Quick PDP description/benefits data, address-aware PDP ETA policy and tested opt-in real Back-in-stock SMS delivery. Related SF-BL-032/045; do not invent ETA, stock, medical benefits or delivery promises. |
| FC-20 | P1 / release management | Founder + Delivery Lead | Record a dated readiness sheet per Class-D gate with owner, evidence URI, reviewer, explicit pass/fail, residual risk and rollback owner; all eight remain OPEN until verified. No GO without sign-off and launch preflight success. |
| FC-21 | P2 / post-launch | Product + Growth | Evaluate further marketing experiments, advanced merchandising, product recommendations, wishlist/reorder based on post-launch conversion and support evidence; respect Feature Flag activation/measurement guardrails. No pre-launch feature-scope expansion. |
| FC-22 | P2 / maintenance | Solution Architect + API/Admin Leads | Incrementally extract oversized module seams with contract/RBAC/idempotency tests and measured improvements, using SF-BL-066; no repo split, new orchestration platform or bulk rewrite. |

## Delivery order and dependencies
- **Wave 0 — preserve active work:** do not overwrite the active uncommitted mobile-nav/product-sheet modifications or blindly merge worktrees. Validate exact git status before unrelated code changes.
- **Wave 1 — production-critical integration:** FC-02 → FC-03/04/05/12; FC-06 and FC-07/08 in parallel subject to authoritative source and content policy; FC-09/10/11/13 to produce external evidence.
- **Wave 2 — focused visual/operations acceptance:** FC-01/14/15/16/17/18/19, with any issue blocking purchase completion immediately promoted to P0.
- **Wave 3 — GO/NO-GO:** FC-20 only after all eight Class-D entries are genuinely closed, provider/restore/rollback drills pass and cross-team owners accept residual risks.
- **Wave 4 — post-launch:** FC-21/22 and enhancements backed by RUM, analytics, support and traffic data.

## Execution rules
1. An item being in this backlog is **not** evidence it is unimplemented. Verify main and named staging environment before writing code.
2. Every implementation task must link Product requirement, domain owner, API/data impact, edge cases, E2E acceptance and rollback. Preserve production business logic and SEO as higher-order constraints.
3. Adopt only separately reviewed design-token and navigation changes; no visual baseline is declared approved without real captures.
4. Payment simulation is available **only locally** and must not appear on staging/production routes.
5. Preserve existing signed-off Oct 9 policies, existing ADRs, historical snapshots and launch-blocker registry; update them via evidence-based review rather than changing status by narrative.
6. This is a planning/decision documentation change only: no release, secrets change, migration execution, provider traffic or production GO is implied.
