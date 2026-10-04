# Storefront Product Backlog

Updated: 2026-10-04.

This backlog records approved product/UX work requests only. It does **not** authorize implementation, deployment, domain-policy changes, or production rollout. Items move to implementation only through a separately authorized task/branch.

Priority convention: **P0 = critical flow / correctness**, **P1 = high-value UX/product**, **P2 = improvement**.

### Current implementation status

- **Implemented in main:** SF-BL-001, SF-BL-002, SF-BL-003, SF-BL-005, SF-BL-006, SF-BL-009, SF-BL-010, SF-BL-011 and SF-BL-012. Relevant delivery includes ProductCard comparison-price removal, first-party Feature Flags with deterministic assignment/targeting/exposure tracking and Admin management, responsive PLP/product-discovery work, Cart presentation, shared Cart quantity state, Cart/Checkout UX/AX hardening, and Footer modernization.
- **Ongoing bounded epic:** SF-BL-004. The latest delivered slice improves Cart/Checkout feedback, accessible quantity controls, purchase-progress semantics and shared touch-target behavior. Storefront UI/UX/AX remains intentionally continuous and should be delivered as reviewed slices rather than treated as one atomic completion flag.
- **Implemented:** SF-BL-002 now provides first-party boolean Feature Flags with kill switch, environment/route/surface/auth-state scoping, Customer/Session/Anonymous allow/deny targeting, deterministic percentage rollout, stable server-owned subject cookies, development/test overrides that fail closed in production, versioned assignment, idempotent exposure recording, RBAC-protected Admin CRUD and SSR/server evaluation helpers. No production experiment is activated merely by this implementation.
- **Framework and Admin console implemented; formula input pending:** SF-BL-007 now has versioned Category ranking revisions/scores, server-side pre-pagination ordering, deterministic fallback/tie-breaking, ranking-version traceability, capability-gated Admin APIs, preview/history, CSV/text import of exact `productId,score` formula output, Draft Revision creation and explicit activation. The exact Product/Business formula, signals and weights remain intentionally undefined; Admin never invents score weights and activation requires authoritative formula output.
- **Migration tooling implemented; data application/source evidence pending:** SF-BL-008 now has review/sales target tables, an idempotent importer, provenance-preserving normalization, snapshot/reconciliation output and 3 captured public-approved legacy reviews. Live review application still requires the project migration DB to be available. Historical sales remains source-gated because the public WooCommerce Store API does not expose authoritative units-sold/total-sales data; an authenticated authoritative export is still required and no sales values are fabricated.
- **Performance follow-up completed:** the newest sort path is backed by dedicated active-product and brand/created-at indexes via migration 0029_storefront_newest_sort_indexes.js.


## SF-BL-001 — Remove comparison price from ProductCard and re-optimize cards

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

- **Priority:** P2 / UX Cleanup.
- **Context:** Raw identifiers such as `SKU: LEGACY-WC-6893` are implementation details and add visual noise for shoppers.
- **Requirement:** Remove SKU code from customer-facing Cart presentation.
- **Requirement:** Keep SKU identity in backend/domain/cart-line/order data for correctness, reconciliation and Admin operations.
- **Requirement:** Do not replace the raw SKU with another internal identifier.
- **Acceptance:** No Cart line renders raw SKU codes to shoppers.
- **Acceptance:** Variant/product differentiation remains understandable through user-facing attributes/title when applicable.
- **Edge cases:** legacy SKUs, variants with similar product names, missing variant labels.

## SF-BL-011 — Remove V1 guest-checkout explanatory copy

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

## Suggested delivery order

1. SF-BL-006 + SF-BL-005 together as one cart-state UX slice.
2. SF-BL-001 ProductCard simplification on top of the new cart control.
3. SF-BL-003 PLP mobile structure.
4. SF-BL-004 Storefront-wide bounded polish slices.
5. SF-BL-002 Feature Flag framework before experiments/staged rollouts that depend on it.
6. SF-BL-008 can run as an independent legacy-data migration stream once authoritative source access and the target data contract are confirmed.
7. SF-BL-007 remains blocked until the Category ranking formula/signals are explicitly provided; if its formula uses historical sales, complete/reconcile SF-BL-008 first.

This ordering is a recommendation, not implementation authorization.
