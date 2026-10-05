# Storefront Product Backlog

Updated: 2026-10-05.

This backlog records approved product/UX work requests only. It does **not** authorize implementation, deployment, domain-policy changes, or production rollout. Items move to implementation only through a separately authorized task/branch.

Priority convention: **P0 = critical flow / correctness**, **P1 = high-value UX/product**, **P2 = improvement**.

### Current implementation status

- **Implemented in main:** SF-BL-001, SF-BL-002, SF-BL-003, SF-BL-005, SF-BL-006, SF-BL-009, SF-BL-010, SF-BL-011 and SF-BL-012. Relevant delivery includes ProductCard comparison-price removal, first-party Feature Flags with deterministic assignment/targeting/exposure tracking and Admin management, responsive PLP/product-discovery work, Cart presentation, shared Cart quantity state, Cart/Checkout UX/AX hardening, and Footer modernization.
- **Ongoing bounded epic:** SF-BL-004. The Storefront Visual Redesign V2 sequence SF-BL-014 through SF-BL-024 is now implemented: shared visual foundations, ProductCard, Header/Search, PLP, PDP, Homepage merchandising, Cart, Checkout, feedback/micro-interactions, styling consolidation and the responsive Visual/AX matrix closure. SF-BL-004 remains intentionally continuous for future reviewed UX/AX slices rather than being treated as a permanent atomic completion flag.
- **Implemented:** SF-BL-002 now provides first-party boolean Feature Flags with kill switch, environment/route/surface/auth-state scoping, Customer/Session/Anonymous allow/deny targeting, deterministic percentage rollout, stable server-owned subject cookies, development/test overrides that fail closed in production, versioned assignment, idempotent exposure recording, RBAC-protected Admin CRUD and SSR/server evaluation helpers. No production experiment is activated merely by this implementation.
- **Framework and Admin console implemented; formula input pending:** SF-BL-007 now has versioned Category ranking revisions/scores, server-side pre-pagination ordering, deterministic fallback/tie-breaking, ranking-version traceability, capability-gated Admin APIs, preview/history, CSV/text import of exact `productId,score` formula output, Draft Revision creation and explicit activation. The exact Product/Business formula, signals and weights remain intentionally undefined; Admin never invents score weights and activation requires authoritative formula output.
- **Migration tooling implemented; data application/source evidence pending:** SF-BL-008 now has review/sales target tables, an idempotent importer, provenance-preserving normalization, snapshot/reconciliation output and 3 captured public-approved legacy reviews. Live review application still requires the project migration DB to be available. Historical sales remains source-gated because the public WooCommerce Store API does not expose authoritative units-sold/total-sales data; an authenticated authoritative export is still required and no sales values are fabricated.
- **Performance follow-up completed:** the newest sort path is backed by dedicated active-product and brand/created-at indexes via migration 0029_storefront_newest_sort_indexes.js.
- **2026-10-05 reconciliation:** see [Backlog Reconciliation](backlog-reconciliation-2026-10-05.md). Concurrent main fixes `4e958f8`, `11a8700`, `51aa79d` and `281cd27` closed the reported ProductCard/filter/request-count, local Admin TOTP usability, Persian typography, Daromarket logo and ENAMAD visual items during reconciliation. The numbered owner-independent Storefront queue is now closed; SF-BL-007/008/032/045 retain external source/provider/business gates.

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

- **Status:** Partial / source-gated. Import tooling and review provenance are implemented; authoritative historical sales export and production application remain pending.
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

- **Status:** Implemented in main; ENAMAD image treatment remains a separate follow-up.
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
- **Legacy Review/Sales migration tooling:** covered by SF-BL-008; tooling implemented, live application/source evidence still pending.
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

- **Status:** Implemented for domain/moderation/public-read scope; see [Reviews & Ratings Domain](../implementation/storefront-reviews-ratings-domain.md).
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

## Suggested sequential delivery order

All numbered owner-independent Storefront implementation work through SF-BL-053 is now merged into `main` or explicitly source/provider-gated. During this reconciliation, `4e958f8` closed SF-BL-050/051/052, `51aa79d` closed SF-BL-049 and `281cd27` closed SF-BL-053.

There is no remaining owner-independent numbered Storefront implementation item at this reconciliation point. Dependency-maintenance review, manual acceptance and repository/worktree cleanup are tracked in the reconciliation document rather than as Storefront product items.

The following work stays gated rather than receiving invented implementation:

- **SF-BL-007:** authoritative Category Ranking formula/signals/weights.
- **SF-BL-008:** authoritative historical sales export and production migration application.
- **SF-BL-032:** external SMS provider/delivery activation.
- **SF-BL-045:** address-aware PDP ETA contract and authoritative public Product specification assignments.

This ordering does not override the eight production-launch Class-D blockers.
