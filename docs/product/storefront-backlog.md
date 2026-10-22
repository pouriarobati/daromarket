# Storefront Product Backlog

Updated: 2026-10-11.

This backlog records approved product/UX work requests and requested technical, performance, security and operational follow-ups. It does **not** authorize implementation, deployment, domain-policy changes, or production rollout. Items move to implementation only through a separately authorized task/branch.

**2026-10-15 remediation intake:** [Admin/Checkout/Shipping/Mobile fixes and session-exposure security P0](checkout-admin-mobile-security-fixes-2026-10-15.md) records DM-FIX-01..07 and DM-SEC-08. It supersedes the earlier left-sidebar and raised-notch visual directions, keeps existing domain permissions/provider ownership, and requires server-side Checkout recovery expiry/revocation plus safe diagnostic redaction. All eight tasks are **OPEN**; this addendum does not alter the 66 historical SF-BL statuses.

**2026-10-11 Founder Council addendum:** [Final Cross-Functional Decisions and Execution Backlog](founder-council-final-backlog-2026-10-11.md) reconciles the Founder design, color, detailed UX, feature and architecture councils, including the later approved five-destination mobile bottom navigation. It records 22 evidence/acceptance work packages FC-01..FC-22 (P0/P1/P2). These are **not 22 newly missing implementation features**: the existing 66-item SF-BL numbering/count/status remain unchanged, and all eight machine-enforced launch gates stay open pending acceptance.

Priority convention: **P0 = critical flow / correctness**, **P1 = high-value UX/product**, **P2 = improvement**.

### Current implementation status

- **Implemented in main:** SF-BL-001, SF-BL-002, SF-BL-003, SF-BL-005, SF-BL-006, SF-BL-009, SF-BL-010, SF-BL-011 and SF-BL-012. Relevant delivery includes ProductCard comparison-price removal, first-party Feature Flags with deterministic assignment/targeting/exposure tracking and Admin management, responsive PLP/product-discovery work, Cart presentation, shared Cart quantity state, Cart/Checkout UX/AX hardening, and Footer modernization.
- **Ongoing bounded epic:** SF-BL-004. The Storefront Visual Redesign V2 sequence SF-BL-014 through SF-BL-024 is now implemented: shared visual foundations, ProductCard, Header/Search, PLP, PDP, Homepage merchandising, Cart, Checkout, feedback/micro-interactions, styling consolidation and the responsive Visual/AX matrix closure. SF-BL-004 remains intentionally continuous for future reviewed UX/AX slices rather than being treated as a permanent atomic completion flag.
- **Implemented:** SF-BL-002 now provides first-party boolean Feature Flags with kill switch, environment/route/surface/auth-state scoping, Customer/Session/Anonymous allow/deny targeting, deterministic percentage rollout, stable server-owned subject cookies, development/test overrides that fail closed in production, versioned assignment, idempotent exposure recording, RBAC-protected Admin CRUD and SSR/server evaluation helpers. No production experiment is activated merely by this implementation.
- **Framework and Admin console implemented; formula input pending:** SF-BL-007 now has versioned Category ranking revisions/scores, server-side pre-pagination ordering, deterministic fallback/tie-breaking, ranking-version traceability, capability-gated Admin APIs, preview/history, CSV/text import of exact `productId,score` formula output, Draft Revision creation and explicit activation. The exact Product/Business formula, signals and weights remain intentionally undefined; Admin never invents score weights and activation requires authoritative formula output.
- **Authenticated Sales staging verified (2026-10-10):** SF-BL-008 no longer lacks an authoritative WooCommerce sales export. A SHA-256-verified authenticated Product snapshot yields 1,765 explicit Product sales signals. The isolated Cutover Staging clone now contains 1,757 imported historical Product sales snapshots and three approved Reviews. Eight Variable parents and final Production reconciliation remain gated. See [staging evidence](../implementation/woocommerce-sales-snapshot-2026-10-10.md).
- **Performance follow-up completed:** the newest sort path is backed by dedicated active-product and brand/created-at indexes via migration 0029_storefront_newest_sort_indexes.js.
- **2026-10-07 reconciliation:** the numbered owner-independent implementation queue is closed. SF-BL-054/055/056/057/058/060/061 and SF-BL-066 are implemented; SF-BL-059/062/063/064/065 have their owner-independent foundations implemented and retain explicit provider/policy/environment acceptance gates. SF-BL-007/008/032/045 remain source/provider/business gated, while SF-BL-004 remains an intentionally continuous UX/AX epic.
- **Current count:** 66 numbered backlog items: 56 implemented and 10 partial/continuous/gated; there are 0 owner-independent Not Started items. Production readiness still depends on the eight Class-D launch blockers and the explicit gates recorded on partial items.

## SF-BL-001 — Remove comparison price from ProductCard and re-optimize cards

- **Status:** Implemented in main.
- **Priority:** P1 / Must Have for next Storefront polish cycle.
- **Context:** ProductCard currently exposes the neutral `offer.comparison` amount. The user-facing card should no longer show comparison price.
- **Requirement:** Remove comparison-price presentation from ProductCard on Home/PLP/Search/collection surfaces that reuse the canonical card.
- **Requirement:** Rebalance vertical spacing, price hierarchy, title/brand density, availability state and CTA/quantity area after removal so the card does not retain dead space.
- **Requirement:** Preserve Pricing domain data and Admin comparison-price capability; this item changes ProductCard presentation only unless a later requirement explicitly changes PDP/domain semantics.
- **Requirement:** Keep Toman formatting, unavailable-price state, RTL behavior and existing canonical product link intact.
- **Acceptance:** No ProductCard renders the `قیمت مقایسه‌ای` label or comparison amount.
- **Acceptance:** Available, unavailable and unpriced cards remain visually stable with no artificial blank price row.
- **Acceptance:** Mobile/desktop card grids have consistent card height/alignment where content permits and no regression in keyboard/focus behavior.
- **Dependencies:** Existing ProductCard contract and cart-control work in SF-BL-006.
- **Edge cases:** comparison exists while selling is absent/invalid; unavailable product; long Persian title; missing brand/media.

## SF-BL-002 — First-party Feature Flag / Experiment framework

- **Status:** Implemented in main.
- **Priority:** P1 / Should Have before broader experiments and staged UX rollout.
- **Context:** Storefront needs controlled activation, safe rollout and experiment targeting without shipping ad-hoc conditionals.
- **Supported subjects:** authenticated `customerId`, `sessionId`, stable anonymous assignment ID/cookie, and deterministic percentage rollout.
- **Additional targeting:** environment, route/surface, auth state and explicit allow/deny lists. Development/staging may support explicit overrides; production must not expose a public override.
- **Recommendation:** keep sensitive traits/health data out of flag targeting; use opaque identifiers only.
- **Requirement:** Deterministic bucketing so the same subject remains in the same variant until configuration/version changes.
- **Requirement:** Define precedence between explicit user targeting, session targeting, anonymous assignment and percentage rollout.
- **Requirement:** Support boolean flags first; optional multi-variant experiments can be added without changing calling semantics.
- **Requirement:** Include kill switch, start/end window, audit metadata, owner, reason and environment scope.
- **Requirement:** Server-side evaluation for first paint/SSR-sensitive Storefront behavior to avoid flicker and hydration mismatch.
- **Requirement:** Exposure events must be emitted once per evaluated experiment context, not on every render.
- **Acceptance:** A flag can be targeted by customer, session, anonymous assignment or rollout percentage and returns a deterministic result.
- **Acceptance:** Disabling a flag immediately falls back to control behavior without a frontend deploy.
- **Acceptance:** Anonymous-to-authenticated transition has a documented assignment rule and does not silently leak one user's assignment to another.
- **Dependencies:** Analytics/event contract for experiment exposure; Admin configuration surface can be a later follow-up if config starts file/database driven.
- **Security:** no arbitrary client-supplied production flag override; no PII in logs/analytics payloads.

## SF-BL-003 — PLP structure and mobile UX optimization

- **Status:** Implemented in main; additional reported PLP polish is tracked separately below.
- **Priority:** P1 / Must Have.
- **Context:** Category/Brand/Search listing pages need a more compact and discoverable mobile structure without sacrificing desktop information density.
- **Requirement:** Rework information hierarchy for breadcrumb, H1/title, result count, sort, active filters, product grid and pagination/loading state.
- **Requirement:** Mobile filter/sort controls must be compact, thumb-reachable and not consume excessive vertical space.
- **Recommendation:** use a compact sticky action row with `فیلتر` and `مرتب‌سازی`, active-filter count, and drawer/bottom-sheet detail on mobile.
- **Requirement:** Preserve active filter/sort state, result count and scroll position across ordinary interactions/back navigation where feasible.
- **Requirement:** Define loading, empty, no-result, error and partially unavailable-product states.
- **Requirement:** Keep SEO/canonical/faceted-navigation rules server-authoritative; UI changes must not create crawlable duplicate parameter states.
- **Acceptance:** 320px+ mobile widths have no horizontal overflow and filter/sort remain understandable without opening the full control surface.
- **Acceptance:** All controls meet touch-target/focus requirements and work by keyboard.
- **Acceptance:** Desktop PLP remains efficient; mobile optimization must not force desktop into oversized mobile patterns.
- **Note:** Infinite-scroll versus paginated/load-more behavior remains a separate explicit decision unless separately approved.

## SF-BL-004 — Storefront UI / UX / AX improvement epic

- **Status:** Partial / continuous epic. Major V2 slices are implemented; newly reported visual/UX issues remain bounded follow-ups.
- **Priority:** P1 / Continuous epic, delivered as bounded slices.
- **Scope:** Header/navigation, Home, PLP, Search, PDP, ProductCard, Cart, Checkout, Footer and shared feedback/loading/error states.
- **UX goals:** lower cognitive load, stronger action hierarchy, clearer commerce state, better product discovery and consistent mobile/desktop behavior.
- **UI goals:** consistent typography, spacing, icons, elevation/borders, card rhythm, responsive density and component states through the existing Design System.
- **AX goals:** WCAG 2.2 AA-oriented keyboard access, visible focus, semantic landmarks/headings, labels/errors, contrast, 44x44 touch targets, reflow/zoom, RTL reading order and reduced-motion handling where relevant.
- **Requirement:** Review skeleton/loading, empty, disabled, success and failure states instead of polishing only happy paths.
- **Requirement:** Do not introduce unsupported trust/medical/commercial claims as decoration.
- **Acceptance:** Each shipped slice includes responsive review, keyboard/focus checks, RTL/reflow check and targeted visual regression evidence.
- **Acceptance:** Shared issues are fixed in primitives/components rather than copied page-specific CSS where possible.
- **Dependencies:** canonical Design System and approved Storefront source hierarchy.

## SF-BL-005 — Cart quantity badge

- **Status:** Implemented in main.
- **Priority:** P0 / Must Have.
- **Context:** The Storefront cart entry point should visibly communicate how many units are currently in the cart.
- **Recommendation:** badge value represents the **sum of line-item quantities**, not the number of distinct SKUs; this can be changed by product decision before implementation.
- **Requirement:** Show no badge for an empty cart; show the current count after add/increment/decrement/remove and after cart hydration/reload.
- **Requirement:** Badge uses the same authoritative cart client state as Cart/Checkout, with no separate counter that can drift.
- **Requirement:** Define compact overflow presentation for large counts (for example `99+`) without changing the underlying quantity.
- **Acceptance:** Badge updates immediately with successful/optimistic cart mutations and reconciles with the server response.
- **Acceptance:** Refresh/session restore produces the same count as the cart lines.
- **Acceptance:** Badge is announced accessibly without creating repetitive screen-reader noise.
- **Dependencies:** SF-BL-006 shared cart state/mutation model.

## SF-BL-006 — Inline ProductCard quantity controls and cart synchronization

- **Status:** Implemented in main; request-count optimization is tracked separately below.
- **Priority:** P0 / Must Have.
- **Context:** After adding a product, the current ProductCard button remains in its default `افزودن به سبد` state, hiding the quantity already in Cart.
- **Requirement:** Before add, render the normal add-to-cart action. After quantity becomes > 0, replace it with an inline quantity stepper showing the current cart quantity plus increment/decrement controls.
- **Requirement:** Increment/decrement from ProductCard must update the authoritative cart and immediately propagate to cart badge, cart drawer/page and totals derived from the same state.
- **Recommendation:** optimistic UI with per-line mutation serialization/reconciliation; on failure rollback to the last confirmed server quantity and show a non-destructive error state.
- **Requirement:** At quantity 1, decrement transitions to remove/zero behavior with a clear interaction; do not allow negative quantity.
- **Requirement:** Prevent double-click/race conditions, duplicate requests and stale responses from overwriting a newer quantity.
- **Requirement:** Respect stock/purchase eligibility and backend quantity limits; do not let optimistic state imply a quantity the server rejected.
- **Requirement:** ProductCard, PDP and Cart must converge on one cart-state abstraction rather than separate local counters.
- **Acceptance:** Add 1 → card changes to stepper with `1`; `+` produces `2`; `-` returns to `1`; final remove returns to the add button.
- **Acceptance:** Every accepted mutation is reflected consistently in header badge, Cart and Checkout-facing cart snapshot.
- **Acceptance:** Network/API failure rolls back or reconciles deterministically and gives actionable feedback without losing the confirmed cart state.
- **Acceptance:** Controls remain usable at 320px width, keyboard accessible, RTL-correct and have explicit disabled/loading states.
- **Edge cases:** product becomes unavailable, price changes, stock limit reached, concurrent updates from Cart page and ProductCard, session restore, anonymous/auth transition.

## SF-BL-007 — Category product ranking / sorting engine (formula pending)

- **Status:** Partial / blocked on authoritative Product/Business formula output. Framework and Admin console are implemented.
- **Priority:** P1 / Planned, blocked on product formula.
- **Context:** Category PLPs need a first-party default product ordering capability whose ranking formula will be supplied later.
- **Scope:** Ordering of products **inside a Category/Subcategory result set**. This is distinct from user-selected sort modes such as price/newest/bestseller.
- **Requirement:** Do not invent or hard-code ranking weights before the product formula is provided.
- **Requirement:** Ranking must execute server-side before pagination so page boundaries are stable and the browser does not re-sort an already paginated result.
- **Requirement:** The eventual formula/configuration must be versioned so an order can be traced to the ranking version that produced it.
- **Requirement:** Use a deterministic tie-breaker after the formula score to prevent unstable pagination and reshuffling between equivalent scores.
- **Requirement:** Define a safe fallback order when a score is unavailable, stale, or the ranking feature is disabled.
- **Requirement:** Keep SEO canonical/pagination ownership independent from ranking score changes; ranking must not create alternate crawlable URLs by itself.
- **Recommendation:** evaluate rollout behind SF-BL-002 Feature Flags once the formula exists, allowing control versus ranked ordering without a new deploy.
- **Recommendation:** expose an Admin/debug preview of product order and score inputs before production activation; the UI must not expose internal score details to customers.
- **Acceptance:** Given the same category, ranking version and authoritative input snapshot, the API returns the same order.
- **Acceptance:** Pagination is applied only after ranking and does not produce duplicates/missing products across adjacent pages for a stable snapshot.
- **Acceptance:** Disabling the ranking feature restores the documented fallback order.
- **Dependencies:** Product ranking formula from Product/Business; input-data ownership; SF-BL-002 for controlled rollout if used.
- **Open decision:** exact formula, signals, weights, refresh cadence, category-specific overrides and manual merchandising interaction are intentionally TBD until supplied.

## SF-BL-008 — Migrate legacy Daromarket product reviews/comments and sales data

- **Status:** Partial / Production-cutover gated. Authenticated Product sales source and isolated staging apply are verified (1,757 sales snapshots, 3 approved Reviews). Eight Variable parent mappings and final Production migration/reconciliation remain pending; see [staging evidence](../implementation/woocommerce-sales-snapshot-2026-10-10.md).
- **Priority:** P1 / Must Have before final legacy-data cutover if the source data is available and valid.
- **Domains:** Migration, Catalog, Reviews, Analytics/Commerce history; not a Storefront-only task.
- **Context:** Product content/media/pricing have already been migrated from the legacy Daromarket/WooCommerce source, but historical product reviews/comments and product sales signals also need extraction, mapping and import.
- **Requirement:** First inventory the authoritative source fields and distinguish public Product Reviews from ordinary WordPress comments, spam/trash/pending records and non-product comments.
- **Requirement:** Preserve source product identity through the existing legacy-product crosswalk; never map a review or sales record to a product by title alone.
- **Review data:** preserve legacy review/comment ID, product mapping, rating when present, review text, public display name, created timestamp, moderation/publication status, parent/reply relationship when applicable, and verified-purchase flag only if the source actually proves it.
- **Privacy:** do not migrate private email, IP address, user-agent or other source PII into public/storefront review data unless there is a separately approved operational requirement and lawful retention basis.
- **Requirement:** Imported reviews must be distinguishable as migrated historical records for audit/idempotency while displaying normally when approved/published.
- **Sales data:** extract the authoritative per-product historical sales signal(s) available from the legacy system. Do not infer sales from review count, stock, popularity, page views or other proxies.
- **Open sales contract:** exact target fields are intentionally pending source discovery. Candidates include lifetime units sold and dated order-line aggregates; revenue/order/customer-level migration must not be assumed without explicit scope.
- **Requirement:** If reliable historical order-line data exists, prefer reconstructable aggregates from completed/eligible orders over a mutable cached counter. If only a legacy aggregate counter exists, record its source and limitations.
- **Requirement:** Preserve source timestamps/timezone semantics and document the cutoff timestamp so post-cutoff legacy activity is not silently lost.
- **Requirement:** Migration must be idempotent and restartable; rerunning it must not duplicate reviews or sales aggregates.
- **Requirement:** Produce reconciliation evidence: source count, mapped count, imported count, skipped count with reason, unmapped product IDs, duplicates and validation failures.
- **Requirement:** Imported sales data must not directly change inventory, price, payment/order state or financial accounting.
- **Acceptance:** Every imported review and sales aggregate has a stable legacy provenance key and valid target Product mapping.
- **Acceptance:** Source/target reconciliation is explainable with zero silent drops.
- **Acceptance:** Re-running the importer leaves target counts/values unchanged except for newly discovered source records after the documented cutoff policy.
- **Acceptance:** Storefront review/rating totals, when later enabled, derive from imported approved review records rather than fabricated summary values.
- **Dependency:** access to authoritative legacy WooCommerce/WordPress data or export. Public Store API data alone must not be assumed sufficient for complete review/sales migration.
- **Relationship:** the sales dataset may later become an input to SF-BL-007, but no ranking semantics are implied until the ranking formula is explicitly approved.

## SF-BL-009 — Show product image in Cart

- **Status:** Implemented in main.
- **Priority:** P1 / Must Have.
- **Context:** Cart lines currently lack a product image, reducing recognition and making the cart harder to scan.
- **Requirement:** Show the authoritative primary product image for each cart line.
- **Requirement:** Use a stable fallback/placeholder when media is missing or fails to load.
- **Requirement:** Preserve responsive layout, avoid layout shift, and keep image dimensions bounded on mobile and desktop.
- **Requirement:** Prefer the authoritative SKU/variant image if the cart contract later exposes one; otherwise use the product primary image.
- **Acceptance:** Each normal cart line shows a product image or stable fallback without breaking layout.
- **Acceptance:** 320px+ layouts remain readable with image, title, quantity, price and remove action visible without horizontal overflow.
- **Dependencies:** Cart presentation contract/media availability.
- **Edge cases:** missing media, broken URL, legacy product, multiple variants with similar titles.

## SF-BL-010 — Hide raw SKU code from Cart UI

- **Status:** Implemented in main.
- **Priority:** P2 / UX Cleanup.
- **Context:** Raw identifiers such as `SKU: LEGACY-WC-6893` are implementation details and add visual noise for shoppers.
- **Requirement:** Remove SKU code from customer-facing Cart presentation.
- **Requirement:** Keep SKU identity in backend/domain/cart-line/order data for correctness, reconciliation and Admin operations.
- **Requirement:** Do not replace the raw SKU with another internal identifier.
- **Acceptance:** No Cart line renders raw SKU codes to shoppers.
- **Acceptance:** Variant/product differentiation remains understandable through user-facing attributes/title when applicable.
- **Edge cases:** legacy SKUs, variants with similar product names, missing variant labels.

## SF-BL-011 — Remove V1 guest-checkout explanatory copy

- **Status:** Implemented in main.
- **Priority:** P2 / UX Cleanup.
- **Context:** The Checkout recipient-information step currently shows the sentence `برای V1 خرید مهمان فعال است و شماره موبایل الزامی است.` under the `اطلاعات دریافت‌کننده` heading.
- **Requirement:** Remove this sentence from customer-facing Checkout UI.
- **Requirement:** Do not change guest-checkout capability, mobile-number validation, authentication flow or checkout business rules as part of this item.
- **Requirement:** Keep the mandatory mobile requirement communicated through the field label, required state, validation and error messaging instead of implementation/version copy.
- **Acceptance:** The sentence is no longer rendered in Checkout.
- **Acceptance:** Mobile number remains required wherever the current Checkout contract requires it.
- **Acceptance:** Validation errors remain explicit and accessible; removing the copy must not reduce form clarity.
- **Acceptance:** No `V1`, internal rollout terminology or implementation-status wording remains in the visible Checkout flow for this behavior.
- **Dependencies:** Existing Checkout recipient-information form and validation contract.

## SF-BL-012 — Footer UI/UX redesign and responsive cleanup

- **Status:** Implemented; responsive Footer and the bounded ENAMAD media treatment are complete.
- **Priority:** P1 / Must Have.
- **Parent epic:** SF-BL-004 — Storefront UI / UX / AX improvement.
- **Context:** The Storefront Footer needs a dedicated redesign rather than incremental CSS fixes so its content hierarchy, responsiveness and visual quality are coherent with the rest of the Storefront.
- **Requirement:** Rework Footer information architecture so only useful customer-facing navigation, support, trust/legal and brand information remains; remove redundant or low-value blocks rather than preserving them for visual symmetry.
- **Requirement:** Establish clear visual hierarchy for section headings, links, secondary/legal information and brand/contact content.
- **Requirement:** Make the Footer fully responsive from 320px mobile through desktop without overflow, awkward empty columns or excessive vertical whitespace.
- **Requirement:** Define intentional mobile behavior for multi-column sections, using stacked groups and/or accessible collapsible groups only where that reduces cognitive load.
- **Requirement:** Replace low-quality/inconsistent icon treatment with the Storefront's approved icon system; icons must not be relied on as the only accessible label.
- **Requirement:** Align typography, spacing, borders, background treatment and interaction states with the canonical Storefront Design System rather than page-specific styling.
- **Requirement:** Preserve RTL reading order and logical keyboard/focus order.
- **Requirement:** Footer links must have visible hover/focus states, adequate contrast and a minimum practical touch target on compact layouts.
- **Requirement:** Do not add unverified trust claims, certifications, social links, contact channels or legal text merely to fill the Footer.
- **Requirement:** Keep SEO-relevant internal links crawlable as normal anchors and avoid duplicating large navigation structures without information-architecture value.
- **Acceptance:** Footer has no horizontal overflow at supported mobile widths and does not create disproportionately large dead space on desktop.
- **Acceptance:** All visible links and controls are keyboard reachable, visibly focused and understandable without icon-only interpretation.
- **Acceptance:** Mobile and desktop layouts preserve the same essential information while adapting density appropriately.
- **Acceptance:** Visual regression review covers Home, PLP/PDP and Checkout-adjacent pages that render the shared Footer.
- **Acceptance:** Shared Footer implementation remains one reusable component/system rather than divergent page-specific variants.
- **Dependencies:** Canonical Storefront tokens/components and approved Footer content/links.
- **Open decision:** final content groups and any removable legacy Footer block should be confirmed during the redesign review; absence of verified content should result in omission, not placeholder copy.

## 2026-10-04 approved improvement backlog expansion

The user explicitly approved adding all previously proposed improvement ideas to the backlog and proceeding **one item at a time**. Sequential implementation is authorized for items that are not blocked by external business/provider/data inputs. Each item still requires its own focused branch/change set, relevant validation and merge before starting the next item.

### Existing backlog items that already cover prior recommendations

- **Feature Flag framework + Admin management:** covered by SF-BL-002 and implemented in main.
- **Category Ranking engine + Admin preview/import/activation:** covered by SF-BL-007; framework/console implemented, exact Product/Business formula still pending.
- **Legacy Review/Sales migration tooling:** SF-BL-008 authenticated source and isolated staging apply verified; eight Variable crosswalks and Production cutover still gated.
- **Footer redesign:** covered by SF-BL-012 and implemented in main.
- **Storefront UI/UX/AX continuous work:** parent epic remains SF-BL-004.

## SF-BL-013 — Storefront Visual Redesign V2 epic

- **Status:** Implemented for the approved SF-BL-014 through SF-BL-024 sequence.
- **Priority:** P1 / Must Have.
- **Goal:** move Storefront from incremental polish to a coherent, branded, production-grade visual system.
- **Scope:** Visual Foundation, ProductCard, Header/Search, Home, PLP, Search, PDP, Cart, Checkout, shared feedback states and responsive behavior.
- **Rule:** preserve backend/API/SEO/business semantics unless a child item explicitly requires a contract change.
- **Acceptance:** page-level visual changes are composed from shared tokens/primitives/components rather than another layer of page-specific patches.

## SF-BL-014 — Storefront Visual Foundation V2

- **Status:** Implemented; see [Storefront Visual Foundation V2](../implementation/storefront-visual-foundation-v2.md).
- **Priority:** P1 / First implementation slice.
- **Requirement:** finalize typography scale, color roles, surfaces, borders, radii, elevation, spacing rhythm, grid/container widths, breakpoints, icon sizing and motion/focus states.
- **Requirement:** strengthen Daromarket-specific visual identity without pixel-copying another retailer.
- **Requirement:** retain Persian/RTL-first behavior and current accessibility constraints.
- **Acceptance:** core tokens cover mobile/desktop density and remove the need for ad-hoc page constants for common spacing/type/surface decisions.

## SF-BL-015 — ProductCard V2 redesign

- **Status:** Implemented; see [Storefront ProductCard V2](../implementation/storefront-product-card-v2.md).
- **Priority:** P1.
- **Requirement:** rebuild information hierarchy around image → brand/title → price → availability → cart action/stepper.
- **Requirement:** reduce dead space and technical labels; keep long Persian titles, missing media, unpriced and unavailable states stable.
- **Requirement:** reuse authoritative shared Cart quantity state.
- **Acceptance:** compact mobile and desktop cards retain clear action hierarchy with no overflow, duplicate commercial semantics or layout jump.

## SF-BL-016 — Header and Search shell V2

- **Status:** Implemented; see [Storefront Header and Search V2](../implementation/storefront-header-search-v2.md).
- **Priority:** P1.
- **Requirement:** redesign brand/search/account/cart hierarchy, responsive density and sticky behavior.
- **Requirement:** search must be visually dominant enough for product discovery without crowding commerce actions.
- **Requirement:** preserve crawlable/navigation semantics and no-bottom-nav decision unless future evidence changes it.
- **Acceptance:** 320px through desktop layouts remain clear, touch-friendly and keyboard/focus correct.

## SF-BL-017 — Homepage merchandising presentation V2

- **Status:** Implemented; see [Storefront Homepage Merchandising V2](../implementation/storefront-home-v2.md).
- **Priority:** P1.
- **Requirement:** preserve Admin-controlled Home section ordering while introducing coherent editorial rhythm, section spacing, backgrounds, headings and collection/banner treatments.
- **Requirement:** avoid a page that visually reads as a flat stack of unrelated components.
- **Acceptance:** Home remains data-driven from the published template but feels intentionally composed across mobile and desktop.

## SF-BL-018 — PLP composition V2

- **Status:** Implemented; see [Storefront PLP Composition V2](../implementation/storefront-plp-v2.md).
- **Priority:** P1.
- **Requirement:** refine title/result-count/filter/sort/grid hierarchy beyond the already implemented responsive mechanics.
- **Requirement:** optimize mobile action density, active-filter visibility, card/grid rhythm and recovery states.
- **Acceptance:** category/brand/search listing surfaces share one coherent discovery language while preserving URL/SEO/filter state.

## SF-BL-019 — PDP visual redesign V2

- **Status:** Implemented; see [Storefront PDP Visual Redesign V2](../implementation/storefront-pdp-v2.md).
- **Priority:** P1.
- **Requirement:** redesign desktop/mobile composition around gallery, identity, commercial summary, availability/cart action, delivery information and structured content.
- **Requirement:** prevent product description/metadata from competing visually with purchase actions.
- **Acceptance:** primary purchase decision information is visible and understandable without excessive scrolling on common viewports.

## SF-BL-020 — Cart visual redesign V2

- **Status:** Implemented; see [Storefront Cart Visual Redesign V2](../implementation/storefront-cart-v2.md).
- **Priority:** P1.
- **Requirement:** refine Cart line density, imagery, quantity/remove actions, summary hierarchy and empty/error/loading states.
- **Requirement:** keep Cart semantics and shared quantity state unchanged.
- **Acceptance:** Cart is fast to scan and manipulate on mobile and desktop with totals/actions clearly separated.

## SF-BL-021 — Checkout compact UX redesign V2

- **Status:** Implemented; see [Storefront Checkout Compact UX V2](../implementation/storefront-checkout-v2.md).
- **Priority:** P1.
- **Requirement:** reduce oversized form surfaces/whitespace, strengthen step hierarchy and keep recipient/shipping/review/payment decisions compact and explicit.
- **Requirement:** preserve validation, pricing and order semantics.
- **Acceptance:** the flow communicates progress, errors and next action without internal implementation wording or unnecessary vertical cost.

## SF-BL-022 — Storefront micro-interactions and feedback system

- **Status:** Implemented; see [Storefront Micro-interactions and Feedback V2](../implementation/storefront-feedback-v2.md).
- **Priority:** P2.
- **Requirement:** define restrained loading, success, error, add-to-cart, quantity and transition feedback using shared motion/feedback primitives.
- **Requirement:** respect reduced-motion and avoid decorative animation that delays commerce actions.
- **Acceptance:** asynchronous actions always have perceivable state without layout instability.

## SF-BL-023 — Storefront styling architecture consolidation

- **Status:** Implemented; see [Storefront Styling Architecture Consolidation](../implementation/storefront-styling-consolidation.md).
- **Priority:** P1 / Technical Debt.
- **Target layering:** tokens → primitives → commerce components → page compositions → bounded responsive overrides.
- **Requirement:** progressively remove superseded polish/theme/page-specific overrides as V2 components replace them.
- **Acceptance:** no duplicated global selector wars, predictable ownership and smaller exception surface.

## SF-BL-024 — Storefront visual/AX QA matrix

- **Status:** Implemented; see [Storefront Visual / AX Matrix Closure](../implementation/storefront-visual-ax-matrix.md).
- **Priority:** P1.
- **Coverage:** 320, 375, 430, tablet, 1280, 1440, 1920; keyboard/focus; RTL; 200% zoom/reflow; long Persian text; missing image; unpriced; unavailable; loading; empty; error.
- **Requirement:** visual-regression baselines only after human acceptance of the redesigned surface.
- **Acceptance:** each V2 page/component slice closes its relevant matrix before merge.

## SF-BL-025 — Reviews & Ratings domain

- **Status:** Implemented for domain/moderation/public-read scope; see [Reviews & Ratings Domain](../implementation/storefront-reviews-ratings-domain.md). Customer submission (delivered buyers, moderated, editable while pending) implemented 2026-10-23; see [Customer review submission](../implementation/storefront-customer-review-submission.md).
- **Priority:** P1.
- **Requirement:** define Review, Rating, moderation state, verified-purchase evidence, replies, aggregates and audit/provenance ownership before live legacy review application.
- **Requirement:** provide Admin moderation workflow and safe public read models.
- **Acceptance:** rating/review summaries are derived from approved records; no fabricated aggregate values.

## SF-BL-026 — Hybrid Load More PLP navigation

- **Status:** Implemented; see [Storefront Hybrid Load More Navigation](../implementation/storefront-hybrid-load-more.md).
- **Priority:** P2.
- **Recommendation:** progressive/load-more UX with durable page URLs/history instead of pure opaque infinite scroll.
- **Requirement:** preserve SEO pagination, back-navigation restoration and accessibility.
- **Acceptance:** users can progressively reveal results without losing canonical/page semantics.

## SF-BL-027 — Search autocomplete and suggestions

- **Status:** Implemented; see [Storefront Search Autocomplete and Suggestions](../implementation/storefront-search-autocomplete.md).
- **Priority:** P1.
- **Requirement:** bounded suggestions for Products/Categories/Brands from first-party search data.
- **Requirement:** keyboard navigation, loading/empty/error states and privacy-safe analytics.
- **Acceptance:** suggestions never become an authoritative price/stock source; selected result routes remain canonical.

## SF-BL-028 — Persian typo-tolerant search

- **Status:** Implemented; see [Storefront Persian Typo-Tolerant Search](../implementation/storefront-persian-typo-search.md).
- **Priority:** P1.
- **Requirement:** improve handling of Persian/Arabic character variants, spacing/half-space, common misspellings and controlled fuzzy matching.
- **Requirement:** version relevance behavior and protect precision with measurable evaluation cases.
- **Acceptance:** typo tolerance improves recall without silently replacing authoritative catalog filtering.

## SF-BL-029 — Discovery facet expansion

- **Status:** Implemented; see [Storefront Discovery Facet Expansion](../implementation/storefront-discovery-facets.md).
- **Priority:** P1.
- **Scope:** availability, price ranges and other evidence-backed attributes in addition to current Brand filtering.
- **Requirement:** server-authoritative counts, URL state, deterministic composition and explicit SEO/noindex rules.
- **Acceptance:** filters remain performant and do not create uncontrolled crawlable facet combinations.

## SF-BL-030 — Product recommendations

- **Status:** Implemented for related/similar-product scope; see [Storefront Product Recommendations](../implementation/storefront-product-recommendations.md).
- **Priority:** P2.
- **Scope candidates:** related/similar products first; frequently-bought-together only after trustworthy order/sales signals.
- **Requirement:** recommendation provenance, fallback behavior and no fabricated popularity.
- **Acceptance:** recommendations never override authoritative price/stock/purchasability facts.

## SF-BL-031 — Wishlist

- **Status:** Implemented; see [Storefront Wishlist](../implementation/storefront-wishlist.md).
- **Priority:** P2.
- **Requirement:** customer/anonymous save semantics, merge policy on login, removal and account presentation.
- **Acceptance:** wishlist state is distinct from Cart and does not reserve inventory.

## SF-BL-032 — Back-in-stock notifications

- **Status:** Partial / provider-gated. Provider-neutral subscription/readiness boundary is implemented; external SMS delivery remains provider-gated. See [Storefront Back-in-stock Subscriptions](../implementation/storefront-back-in-stock.md).
- **Priority:** P2.
- **Requirement:** explicit opt-in, verified contact ownership, notification dedupe/cooldown and unsubscribe controls.
- **Acceptance:** no notification claim is sent until authoritative inventory transition criteria are met.

## SF-BL-033 — Pricing operations UX V2

- **Status:** Implemented; see [Pricing Operations UX V2](../implementation/pricing-operations-ux-v2.md).
- **Priority:** P2.
- **Scope:** improve Price History/Scheduled Pricing preview, effective-time clarity, comparison/selling semantics and validation feedback.
- **Acceptance:** Admin can understand current/future timeline state before committing a change.

## SF-BL-034 — Merchandising rules engine

- **Status:** Implemented; see [Merchandising Rules Engine](../implementation/merchandising-rules-engine.md).
- **Priority:** P2.
- **Requirement:** unify manual pins/boosts, collection/category merchandising and future campaign/ranking overrides with explicit precedence/versioning.
- **Rule:** do not blend this with the Product/Business ranking formula without an ownership contract.
- **Acceptance:** every ordering override is auditable and previewable.

## SF-BL-035 — Product Quality Score

- **Status:** Implemented; see [Product Quality Score](../implementation/product-quality-score.md).
- **Priority:** P1.
- **Requirement:** evidence-based completeness score for media, Brand, taxonomy, description/content, pricing, inventory, SEO and other approved product-readiness facts.
- **Requirement:** score is operational guidance, not a public quality/medical claim.
- **Acceptance:** Admin can identify incomplete products and see which checks caused the score.

## SF-BL-036 — Catalog Data Quality & Migration Control Center

- **Status:** Implemented; see [Catalog Data Quality & Migration Control Center](../implementation/catalog-data-quality-control-center.md).
- **Priority:** P1.
- **Scope:** missing/unmapped media, Brand/Category gaps, pricing/inventory anomalies, duplicate legacy identities, unmapped reviews/sales and migration reconciliation.
- **Requirement:** no destructive auto-fix without explicit workflow/permission.
- **Acceptance:** operators can drill from aggregate issue counts to affected entities and provenance.

## SF-BL-037 — SEO Health Dashboard

- **Status:** Implemented; see [SEO Health Dashboard](../implementation/seo-health-dashboard.md).
- **Priority:** P1.
- **Scope:** missing/invalid metadata, canonical/indexability mismatch, orphan routes, redirect chains, sitemap inconsistencies and migration exceptions.
- **Requirement:** use authoritative SEO/route data; do not fabricate external ranking/traffic metrics.
- **Acceptance:** actionable issues link to the owning Admin/SEO workflow.

## SF-BL-038 — Real User Monitoring (RUM)

- **Status:** Implemented; see [Storefront RUM](../implementation/storefront-rum.md).
- **Priority:** P1.
- **Scope:** LCP, INP, CLS, navigation timing and bounded route/device context.
- **Privacy:** no sensitive query text, PII or health/product-intent leakage.
- **Acceptance:** production performance can be segmented by route class/device and tied to release monitoring.

## SF-BL-039 — Checkout funnel analytics

- **Status:** Implemented; see [Checkout Funnel Analytics](../implementation/checkout-funnel-analytics.md).
- **Priority:** P1.
- **Scope:** Cart → recipient → shipping → review → payment initiation → order outcome.
- **Requirement:** stable event semantics, dedupe and privacy-safe identifiers.
- **Acceptance:** conversion/drop-off can be measured without reconstructing user-entered form content.

## SF-BL-040 — Experiment exposure analytics

- **Status:** Implemented; see [Experiment Exposure Analytics](../implementation/experiment-exposure-analytics.md).
- **Priority:** P1.
- **Dependency:** SF-BL-002.
- **Requirement:** durable exposure denominator, assignment version, eligible population and outcome join rules before reporting uplift.
- **Acceptance:** no A/B uplift is reported without a valid exposure denominator and predeclared experiment contract.

## SF-BL-041 — Payment/Order/Inventory reconciliation dashboard

- **Status:** Implemented; see [Payment / Order / Inventory Reconciliation](../implementation/payment-order-inventory-reconciliation.md).
- **Priority:** P1.
- **Requirement:** surface state divergence, reconciliation exceptions, stale reservations and provider/order mismatches without mutating state implicitly.
- **Acceptance:** operations can trace each exception to authoritative records/audit and launch an explicit repair/reconcile action where permitted.

## SF-BL-042 — Operational feature kill switches

- **Status:** Implemented; see [Operational Feature Kill Switches](../implementation/operational-feature-kill-switches.md).
- **Priority:** P1.
- **Dependency:** SF-BL-002.
- **Scope candidates:** risky Storefront experiment, Promotion presentation, nonessential recommendation/search enhancements and other explicitly safe-to-disable capabilities.
- **Rule:** never use flags to bypass payment/security/legal validation.
- **Acceptance:** approved features can be disabled server-side without deploy and with audit trail.

## SF-BL-043 — Accessibility regression automation

- **Status:** Implemented; see [Accessibility Regression Automation](../implementation/accessibility-regression-automation.md).
- **Priority:** P1.
- **Scope:** automated accessibility checks plus keyboard/focus smoke coverage for critical Storefront flows.
- **Requirement:** automation supplements rather than replaces manual assistive-technology/device review.
- **Acceptance:** regressions in labels, focusability, obvious contrast/semantic issues fail the relevant CI gate.

## SF-BL-044 — Storefront image delivery optimization

- **Status:** Implemented; see [Storefront Image Delivery Optimization](../implementation/storefront-image-delivery.md).
- **Priority:** P2.
- **Scope:** responsive dimensions/srcset, modern formats where supported, sizing/aspect reservation, lazy/eager policy and CDN/cache validation.
- **Acceptance:** image work improves LCP/bandwidth without changing canonical media ownership or causing CLS.

## SF-BL-045 — PDP functional enrichment

- **Status:** Partially implemented / source-gated; see [PDP Functional Enrichment](../implementation/pdp-functional-enrichment.md).
- **Priority:** P1.
- **Scope:** approved Reviews/Ratings, related products, delivery estimate and structured product information after owning contracts exist.
- **Requirement:** health/trust/commercial claims require authoritative source/ownership.
- **Acceptance:** enrichment is progressively available and does not block core PDP purchase functionality.
- **Current gate:** Reviews/Ratings, related products, Brand/content and existing Product/Breadcrumb structured data are implemented. PDP delivery ETA remains address-dependent on authoritative Shipping zone/rate resolution, and richer Product specification rows remain gated until Catalog exposes authoritative attribute assignments with public labels/units.

## SF-BL-046 — Order tracking UX V2

- **Status:** Implemented; see [Order Tracking UX V2](../implementation/order-tracking-ux-v2.md).
- **Priority:** P1.
- **Requirement:** clear order/shipment timeline, current status, expected delivery information where authoritative, support/recovery actions and empty/error states.
- **Acceptance:** customer-facing status language maps deterministically from authoritative Order/Shipment states.

## SF-BL-047 — Customer Account UX completion

- **Status:** Implemented; see [Customer Account UX V2](../implementation/customer-account-ux-v2.md).
- **Priority:** P1.
- **Scope:** profile, addresses, orders, sessions/security and coherent navigation/state handling.
- **Acceptance:** account surfaces share Storefront V2 visual system and do not expose internal IDs/status codes.

## SF-BL-048 — Reorder / Buy Again

- **Status:** Implemented; see [Reorder / Buy Again](../implementation/reorder-buy-again.md).
- **Priority:** P2.
- **Dependency:** customer order history and current authoritative price/stock/purchasability.
- **Requirement:** rebuild a new Cart from currently eligible items; never replay historical price/stock.
- **Acceptance:** unavailable/ineligible changed products are explained and skipped or require explicit user handling.

## SF-BL-049 — Typography and Persian numeral quality review

- **Status:** Implemented in main by `51aa79d`.
- **Priority:** P1.
- **Resolved:** Storefront now self-hosts Estedad Variable as the primary Persian body/display/commerce face instead of Vazirmatn, while preserving the existing font-token boundary and pinned package delivery.
- **Requirement:** compare approved Persian-first candidates using real ProductCard, PLP, PDP, Cart, Checkout and Admin numeric samples before changing the global token.
- **Requirement:** preserve self-hosting/licensing, Core Web Vitals, font-display behavior, Persian/Latin digit legibility and fallback stability.
- **Acceptance:** typography/numerals are visually approved across mobile/desktop and do not regress CLS/LCP or control sizing.

## SF-BL-050 — ProductCard purchase-control and availability visual fixes

- **Status:** Implemented in main by `4e958f8`.
- **Priority:** P0.
- **Scope:** desktop Add-to-Cart hover/icon treatment, Plus icon optical centering, unavailable overlay responsiveness and compact control alignment.
- **Resolved:** compact Add-to-Cart now retains a centered Plus affordance with inline-flex alignment across resting/hover states, and unavailable overlay text is constrained against wrapping regressions.
- **Requirement:** keep the existing authoritative Cart/availability behavior and fix presentation only unless validation exposes a semantic defect.
- **Acceptance:** desktop hover never loses required visual affordance, Plus/Minus/Trash icons are optically centered, and unavailable treatment remains readable without overflow at supported widths.

## SF-BL-051 — PLP active-filter zero-state/count UX

- **Status:** Implemented in main by `4e958f8`.
- **Priority:** P1.
- **Resolved:** active-filter chips and the compact filter summary now omit the zero-active affordance and show the bounded count only when filters are active.
- **Requirement:** avoid presenting an empty “active filters” affordance as if it contains content; keep the actual count when one or more filters are active.
- **Acceptance:** zero-filter and filtered states are visually unambiguous on mobile/desktop and preserve existing URL/SEO semantics.

## SF-BL-052 — Cart first-add request consolidation

- **Status:** Implemented in main by `4e958f8` for the redundant existing-Cart ensure path.
- **Priority:** P1 / Performance and correctness.
- **Resolved:** `addSku` now reuses the authoritative hydrated Cart version when present instead of issuing a redundant ensure request. First-ever anonymous Cart creation still requires Cart creation plus item mutation, and analytics delivery remains a separate semantic request when flushed.
- **Requirement:** remove redundant Cart network work without weakening version checks, idempotency, lost-response reconciliation, analytics semantics or anonymous-cart ownership.
- **Acceptance:** the minimum necessary requests are issued for first/subsequent adds, with tests locking race/retry behavior and no stale Cart state.

## SF-BL-053 — ENAMAD visual trust-mark integration

- **Status:** Implemented in main by `281cd27`.
- **Priority:** P1.
- **Resolved:** Header/Footer use the Daromarket logo asset, Footer uses the official `trustseal.enamad.ir` image endpoint for the existing ENAMAD identity, and Storefront CSP/test coverage permits that authoritative image source.
- **Requirement:** retain the official verification/image source, responsive sizing, CSP allowance and secure external-link behavior; do not replace it with an unverifiable certification asset.
- **Acceptance:** Footer displays the approved trust-mark visual responsively and the verification destination remains authoritative.

## 2026-10-05 architecture and product review follow-ups

User authorization covers backlog entry only. **Observed** means the stated code path was inspected; its user-visible consequence is an inference until the acceptance scenario is executed. **Measurement required** identifies a performance/operational hypothesis, not an established production incident. These follow-ups were initially **Not Started**; each entry below now carries its current implementation state, dependencies and external decisions. Ownership names identify responsible domains, not assigned people. Prior implemented scope is preserved, including SF-BL-002/029/038/039/040/041/046/047.

## SF-BL-054 — Effective promotion price in discovery filters and sorting

- **Status:** Implemented in main; see [Effective Promotion Price in Discovery](../implementation/effective-promotion-discovery-price.md).
- **Priority / owners:** P0 / Catalog, Search, Pricing, Promotion.
- **Evidence:** Catalog and Search now share the Promotion effective-price expression for range/filter/sort semantics; ProductCard continues to render the same effective Promotion price.
- **Requirement:** use the existing Promotion effective-price policy consistently for displayed prices, price range bounds, counts, filtering and sorting before pagination. Preserve exact IRR rounding, campaign precedence and a consistent evaluation snapshot; do not invent stacking rules or sort only the current frontend page.
- **Acceptance:** a product discounted from 200 to 150 is included in a maximum-price filter of 160 in the same unit. Category, Brand and Search regressions cover ascending/descending order, page boundaries, active/expired/retired campaigns and unchanged Cart/Checkout/Order totals.
- **Related:** SF-BL-029; [previous correctness hardening](../implementation/review-followup-2026-10-03.md).

## SF-BL-055 — Durable order-result recovery and guest tracking

- **Status:** Implemented; see [Durable Checkout Order Recovery](../implementation/durable-checkout-order-recovery.md).
- **Priority / owners:** P0 / Checkout, Order, Customer, Storefront.
- **Evidence:** Checkout now issues an independent HttpOnly recovery capability before commit, exposes a read-only non-PII result endpoint, and Storefront attempts recovery on reload and after an ambiguous Order POST result.
- **Requirement:** provide a durable, owner-scoped order-result/recovery path after reload, navigation and lost responses. Define secure guest tracking and any later account association explicitly; an unverified phone match or order number alone must not grant access. Keep new Cart mutations active-cart-only and preserve successful owner-scoped replay.
- **Acceptance:** successful commit followed by response loss and reload recovers the same order without duplicate inventory reservations. Refreshing confirmation remains useful, guests can recover their result, another Cart/customer cannot read it, and creating a subsequent Cart does not silently destroy the supported recovery path.
- **Related:** SF-BL-046/047 and the existing lost-response recovery work; this extends those scopes rather than replacing them.

## SF-BL-056 — Non-blocking analytics and bounded delivery retries

- **Status:** Implemented; see [Bounded Non-blocking Storefront Telemetry](../implementation/bounded-nonblocking-storefront-telemetry.md).
- **Priority / owners:** P0 / Storefront, Analytics.
- **Evidence:** Analytics/RUM now share a bounded delivery primitive with capped retries/backoff/offline handling, session storage has a non-throwing in-memory fallback, and telemetry enqueue paths cannot propagate into commerce flows.
- **Requirement:** telemetry must never throw into Cart/Checkout or turn a successful mutation into a failure message. Handle unavailable Storage with a bounded in-memory fallback or omitted measurement; bound queues/attempts, add backoff/jitter and offline handling, and handle beacon refusal without an unbounded resend loop. Never replay commerce mutations to recover analytics.
- **Acceptance:** Storage getter/setter failures, offline mode, telemetry 429/5xx and refused beacons do not block checkout navigation or corrupt Cart state. Retry/request volume and retained queue size remain bounded; delayed retries preserve event deduplication.
- **Related:** SF-BL-038/039; preserve existing privacy allowlists.

## SF-BL-057 — End-to-end experiment identity and actual exposure integration

- **Status:** Implemented; see [Experiment Identity Surface Integration](../implementation/experiment-identity-surface.md).
- **Priority / owners:** P1 / Feature Flags, Analytics, Storefront.
- **Evidence:** Feature Flag evaluation now returns the server-owned opaque measurement Session ID used by durable exposure records; browser telemetry adopts that UUID without exposing an authentication token. Cart quantity controls are the first bounded real Storefront experiment surface: evaluation runs only once the quantity-control surface can render, and a missing Flag preserves the existing configured behavior rather than silently changing rollout.
- **Requirement:** define and implement trusted measurement identity correlation without exposing authentication tokens. Connect a separately authorized feature surface to evaluation and actual exposure; specify reload, multi-tab and anonymous-to-authenticated semantics, exposure timing and attribution-window boundaries. Backend existence and synthetic matching-ID tests alone do not establish end-to-end attribution.
- **Acceptance:** real browser journeys in both variants create attributable exposures and outcomes without test-injected matching IDs; repeat renders, prefetches and unsuccessful renders do not inflate the defined denominator. Version changes and conflicting assignments remain explicit. No live experiment is enabled by completing infrastructure tests.
- **Related:** SF-BL-002/040. Preserve the existing implemented contract/Admin scope; activation also needs an agreed primary metric, guardrails, sample-size/stopping policy and no unsupported significance/winner claim.

## SF-BL-058 — Sequential checkout funnel and trusted order attribution

- **Status:** Implemented; see [Sequential Checkout Funnel and Trusted Attribution](../implementation/sequential-checkout-funnel.md).
- **Priority / owners:** P1 / Reporting, Analytics, Checkout, Payment.
- **Evidence:** Checkout reporting now separates raw stage Reach from a versioned `sequential-v2` ordered cohort. Browser event Session IDs are normalized to the server-owned measurement Session, successful Order creation persists an Order↔Session attribution inside the checkout transaction, and Order/Payment stages are joined from authoritative commerce records rather than a client-authored order identifier.
- **Requirement:** distinguish stage reach from an ordered cohort funnel; define session lifetime, entry cohort, sequence, repeat attempts and attribution cutoff. Establish server-trusted order/payment correlation and payment-time semantics while retaining privacy minimization. Client events must not authoritatively establish purchase or revenue.
- **Acceptance:** direct entry, out-of-order/duplicate/missing events, reloads, multiple orders, delayed payments, cancellations and refunds have documented expected counts. A strict sequential funnel has no later-stage numerator outside its predecessor cohort; reports label reach counts separately and reconcile authoritative financial outcomes.
- **Related:** SF-BL-039/040 and SF-BL-057; do not silently reinterpret historical reports without a versioned definition.

## SF-BL-059 — Late payment capture after reservation expiry

- **Status:** Durable late-capture reconciliation implemented / PSP sandbox evidence and compensation policy remain gated; see [Late Payment Capture Reconciliation](../implementation/late-payment-capture-reconciliation.md).
- **Priority / owners:** P0 before real payment activation / Payment, Inventory, Order, Operations.
- **Evidence:** A trusted provider capture is now persisted even when the original inventory reservation is no longer committable. Payment financial truth becomes captured/paid, inventory is not force-committed, automatic Order confirmation is suppressed, Operations receives an error notification, and the existing reconciliation report exposes the critical `paid_reservation_not_committed` state. Duplicate provider events remain idempotent.
- **Requirement:** durably record trusted provider results even when fulfillment cannot commit; define reconciliation-required state, operator alerting and an explicitly approved re-reservation/refund policy. Retain amount/reference verification, replay protection and auditable state transitions. Provider choice, credentials and real capture remain separately authorized.
- **Acceptance:** sandbox cases cover capture after expiry, duplicate/out-of-order callbacks, timeout with unknown provider outcome and reconciliation retry. No received payment disappears through rollback, no inventory is oversold, and compensation cannot execute twice.
- **Related:** SF-BL-041, Payment provider boundary and existing production launch gates.

## SF-BL-060 — Consistent Persian/Arabic digit normalization in authentication

- **Status:** Implemented; see [Localized Numeric Input Normalization](../implementation/localized-numeric-input-normalization.md).
- **Priority / owners:** P1 / Customer Authentication, Checkout, Storefront.
- **Evidence:** Auth, Checkout and Address recipient phones now share one strict normalization boundary for ASCII, Persian and Arabic-Indic digits. OTP verification normalizes supported localized digits before hashing, and the public contract accepts those six-digit forms while strict post-normalization validation remains unchanged.
- **Requirement:** share an explicit input-normalization contract for mobile numbers, OTP and address recipient numbers while retaining strict post-normalization validation and existing retry/expiry controls. Do not treat typography changes as input normalization.
- **Acceptance:** equivalent Persian, Arabic and ASCII digits authenticate identically; supported country-code forms remain compatible, malformed inputs still fail, and no OTP value is logged.
- **Related:** SF-BL-047; distinct from completed SF-BL-049 typography work.

## SF-BL-061 — Authoritative location selection for shipping

- **Status:** Implemented; see [Iran Province / City Delivery Address](../implementation/iran-geo-delivery-address.md).
- **Priority / owners:** P1 / Shipping, Customer Addresses, Checkout.
- **Evidence:** Checkout and Customer Address writes now submit canonical `provinceId` / `cityId`; migration 0043 provides the pinned 1404 Iran reference projection and preserves legacy text/order snapshots.
- **Requirement:** maintain the authoritative location source and stable identifiers with accessible cascading native selection and clear unsupported-location handling. Future dataset updates require a reviewed migration; Shipping cost/ETA remain server-owned.
- **Acceptance:** Province/City mismatch is rejected server-side, City options are scoped to the selected Province, duplicate City names are disambiguated with County context, no free-text Province/City value is submitted, and existing saved/order address text remains readable.
- **Related:** SF-BL-045/047 and Q-FUL-01; this feature establishes location identity but does not invent delivery coverage, fee or ETA.

## SF-BL-062 — Retention and safe expiry for analytics and transient records

- **Status:** Policy-gated cleanup foundation implemented / production durations, legal holds and idempotency tombstone policy remain owner-gated; see [Policy-Gated Retention and Safe Cleanup](../implementation/policy-gated-retention-cleanup.md).
- **Priority / owners:** P1 before production / Security, Analytics, Identity, Operations.
- **Evidence:** Analytics/RUM, authentication challenges, expired/revoked sessions and stale rate-limit windows now have a bounded cleanup boundary with explicit cutoffs, batch limits, dry-run counts, append-only cleanup-run evidence and a restricted database function instead of broad runtime DELETE privileges. The Worker schedules cleanup only when the complete owner-supplied policy is present. Completed idempotency rows are intentionally excluded and surfaced as protected because deleting their replay boundary could permit duplicate committed commerce effects.
- **Requirement:** inventory retained data and approve separate durations/legal holds for analytics, OTP, sessions, rate-limit keys, idempotency responses and durable financial/audit records. Implement bounded, auditable cleanup with least-privilege grants after approval. Define late idempotency replay behavior so expiry cannot allow duplicate committed commerce effects.
- **Acceptance:** dry-run counts, boundary/hold tests, batched execution and failure/resume tests demonstrate only eligible records are affected. Active sessions, recoverable order results, outstanding Outbox work and required audit/order evidence are preserved. Historical-data deletion requires explicit authorization.
- **Related:** historical privacy limitation in [review hardening](../implementation/review-followup-2026-10-03.md) and Q-INF-01; this entry does not approve a purge or a retention duration.

## SF-BL-063 — Production-scale discovery query and request budgets

- **Status:** Measurement harness + evidenced local Search optimization implemented / representative production budgets remain owner/environment-gated; see [Discovery Performance Measurement](../implementation/discovery-performance-measurement.md).
- **Priority / owners:** P1 / Catalog, Search, Database, Performance.
- **Evidence:** The reproducible runner now captures p95/p99, SQL/query latency, pool pressure and sanitized EXPLAIN/BUFFERS evidence from real Catalog/Search application paths. A controlled local-lab run found repeated Search matching work; consolidating the match set reduced the measured Search paths from ~157–160ms p95 / 10 SQL statements to ~36–38ms / 5 statements on the same fixture. The runner explicitly remains non-representative until owner thresholds and budgets are configured and also measures bounded same-subject rate-limit row contention.
- **Requirement:** define representative catalog/order volumes and concurrency, collect `EXPLAIN (ANALYZE, BUFFERS)` on isolated non-sensitive fixtures, and measure p95/p99, database work, pool/lock pressure and request budgets. Examine typo search, facet counts, price sorting, best-selling and analytics traffic; optimize only evidenced bottlenecks.
- **Acceptance:** reproducible plans/load results and agreed budgets exist for representative sizes and pagination depths; correctness and current-price/stock authority remain unchanged. Verify the shared-IP/SSR/browser path does not unfairly reject ordinary shopping. Do not introduce Redis, a search cluster or stale offer caching without separate evidence/architecture review.
- **Related:** SF-BL-028/029/052 and SF-BL-054; retain historical local-fixture performance claims with their limits.

## SF-BL-064 — RUM performance budgets and release regression gates

- **Status:** Release-gate mechanism implemented / production policy and field-data acceptance remain owner/environment-gated; see [RUM Release Regression Gate](../implementation/rum-release-regression-gate.md).
- **Priority / owners:** P1 / Storefront, Performance, Operations.
- **Requirement:** use implemented RUM by route class, device and release to establish an initial baseline, sample sufficiency, alert ownership and regression policy. Proposed good p75 targets are LCP <= 2.5 s, INP <= 200 ms and CLS <= 0.1, following [Web Vitals](https://web.dev/articles/vitals); these are recommendations, not approved production SLOs or measured results.
- **Acceptance:** mobile/desktop results for Home, PLP, PDP, Cart and Checkout show sample counts and release comparison; low-data states do not claim PASS. Budget violations have a documented investigation/rollback process, with lab tests supplementing field measurement.
- **Related:** SF-BL-038/044, SF-BL-056 and Q-INF-01. Preserve existing RUM privacy constraints and avoid duplicate instrumentation.

## SF-BL-065 — Worker stall detection and oldest outstanding delivery monitoring

- **Status:** Monitoring foundation implemented / operational alert routing and failure drill remain environment-gated; see [Worker Progress and Backlog Monitoring](../implementation/worker-progress-monitoring.md).
- **Priority / owners:** P1 before production / Worker, Operations, Observability.
- **Evidence:** [Outbox age](../../apps/api/src/foundation/outbox.ts) is recorded during consumer processing; [worker readiness](../../apps/api/src/worker.ts) checks database readiness. Those signals alone do not establish that work continues to progress.
- **Requirement:** monitor oldest outstanding delivery age, pending/dead-letter counts, relay/consumer progress and successful sweep heartbeats independently of completed-job samples. Distinguish idle/no-work from stalled processing and define approved thresholds, alert routing and recovery steps.
- **Acceptance:** a stopped consumer/relay with a healthy database triggers the expected alert; legitimate idle periods do not. Reservation expiry and other scheduled work have bounded detection evidence, and recovery preserves fencing, replay safety and unfinished deliveries.
- **Related:** [observability policy](../deployment/observability-policy.json), SF-BL-041 and Q-INF-01; configured alerts require actual delivery/drill evidence before operational acceptance.

## SF-BL-066 — Incremental module ownership and large-file decomposition

- **Status:** Implemented baseline / ongoing maintenance; see [Incremental Module Ownership Baseline](../implementation/incremental-module-ownership.md).
- **Priority / owners:** P2 / API, Admin, Architecture.
- **Evidence:** [commerce HTTP registration](../../apps/api/src/http/commerce.ts), [Merchandising application](../../apps/api/src/modules/merchandising/application.ts) and [Admin CommerceApp](../../apps/admin/src/CommerceApp.tsx) combine substantial responsibilities. Existing [boundary checks](../../scripts/foundation/boundaries.mjs) primarily enforce workspace/dependency/configuration rules.
- **Requirement:** identify narrow extraction seams by domain/use case and extend executable checks for approved internal ownership. Preserve routes, contracts, transaction connections, RBAC, auditing and idempotency; retain one backend artifact and first-party ownership. No wholesale rewrite, speculative services or unrelated renaming.
- **Acceptance:** each separately reviewed slice has unchanged behavioral/authorization contracts, relevant regression checks and positive/negative ownership fixtures. Avoid new dependency cycles or moving domain persistence into HTTP/UI coordination.
- **Related:** [module boundaries](../architecture/module-boundaries.md) and the prior Cart mutation dispatcher extraction.

## Suggested sequential delivery order

As of the 2026-10-07 reconciliation, there is no numbered owner-independent Not Started queue. Continue only from explicit evidence/gates rather than reopening completed implementation items:

1. Resolve the eight Class-D production launch blockers with real business/provider/infrastructure evidence.
2. Provide the authoritative inputs for SF-BL-007/008/032/045: Category Ranking formula, legacy sales/export data, SMS provider activation and remaining PDP source contracts.
3. Close the production acceptance gates for SF-BL-059/062/063/064/065: PSP compensation policy/sandbox evidence, retention durations/legal holds, representative performance budgets, RUM release thresholds/field data and worker alert routing/failure drill.
4. Continue SF-BL-004 only as bounded, reported UI/UX/AX slices with visual/regression evidence; do not treat the continuous epic as permission for unbounded redesign.
5. Keep dependency maintenance and incremental module ownership as compatibility-gated maintenance, not scope-expansion work.

Repository/worktree cleanup must preserve active concurrent branches and uncommitted work; stale branches alone are not evidence that their changes are missing from `main`.

The following work stays gated rather than receiving invented implementation:

- **SF-BL-007:** authoritative Category Ranking formula/signals/weights.
- **SF-BL-008:** eight Variable crosswalks, final source refresh and Production migration application.
- **SF-BL-032:** external SMS provider/delivery activation.
- **SF-BL-045:** address-aware PDP ETA contract and authoritative public Product specification assignments.

This ordering does not override the eight production-launch Class-D blockers.
