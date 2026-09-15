# Design implementation plan - canonical handoff

Version 1.0 - 2026-09-15. **Phase 06A: Complete after canonical specification recovery. Phase 06B design-input readiness: PASS.** This is a dependency plan; no runtime phase is started or automatically authorized. [Original 06A PARTIAL evidence](../testing/phase-06a-validation.md) remains historical. [Canonical entry point](../design/canonical-design-principles.md) and [DDR-0001](../decisions/design/0001-canonical-recovered-specification.md) replace the requirement for unavailable PNG/Figma sources for Storefront foundations. Admin final visual design remains Missing.

## Intake gate before implementation

06B uses R01 plus explicit recommended tokens/component behavior; it does not need fabricated mockups. The implementation task must be separately authorized, accept or deliberately revise the recommended token revision, verify licensed font resources (system fallback is already specified), and record accepted rendered component baselines. No historical pixel approval is claimed. Use existing text identity until a verified logo is supplied.

Backend/data gaps do not block generic foundations, but they block claiming the corresponding complete working page/feature. Search, Cart/customer identity, full facets/sort, home merchandising and governed-content provenance need their own approved contracts/data before dependent controls activate. A supported-subset delivery must explicitly name omitted gates, never ship dead controls or fake production data. Content/SEO/legal owners retain production copy/indexability decisions.

## Dependency decision

Retain **06B -> 06C -> 06D -> 06E -> 06F -> 06G** as the recommended delivery order: foundations establish semantics/tokens; shell establishes shared page context; ProductCard/discovery primitives are reused by PLP/PDP/Home; PLP and PDP exercise current authoritative data before the Homepage introduces unresolved composition. 06E and 06F both depend on 06D, not on each other's completed layout; the sequential order reduces review scope rather than implying a technical dependency. Full Search is a separate functional gate for 06C/06E, not a hidden 06B requirement. Admin runs in a future dedicated plan after separate visual intake.

## Test tiers and shared acceptance

- Tier 0 - documentation only: current documentation validator, local links/anchors, source hashes, runtime/lockfile freeze and git diff --check. Used in 06A.2.
- Tier 1 - foundation/component change: affected lint/typecheck, relevant meaningful component/helper tests, affected app build, keyboard/state/contrast/reflow review and scoped screenshots.
- Tier 2 - page phase: Tier 1 plus targeted route/data/error/SEO integration and E2E where affected; mobile/desktop state screenshots and manual keyboard/screen-reader checks.
- Tier 3 - full platform: pnpm check at defined broad phase/release gates or high-risk cross-cutting changes. No repeated runtime suite for unchanged code and no new visual-test dependency without review.

Every phase preserves the [domain mapping](../design/domain-ui-mapping.md), [API mapping](../design/api-ui-mapping.md), [accessibility](../design/accessibility-review.md), [RTL](../design/rtl-guidelines.md) and [SEO contract](../design/seo-design-review.md). Screenshots validate composition against the accepted canonical implementation, not nonexistent Figma. Missing real services/tests fail the relevant check; never turn failures into skips.

## 06B - Production Design System & UI Foundations

- **Scope/components:** implement the accepted token revision, Container/Stack/Cluster/Grid, native Buttons/IconButton/Input/SearchInput/Select/Checkbox/Radio/Switch only as needed, Badge/Alert and feedback states. Reuse accessible disclosure/dialog foundations for later pages. No shell/page redesign or new commerce behavior in this phase.
- **Likely files:** existing apps/storefront/src and app styling/layout; app-local reusable components as necessary, no speculative package root. Existing shared contract/client or tooling files only if an actual scoped need is reviewed; do not create packages/ui by copying R01. Admin visual migration excluded.
- **Backend dependencies:** none new. Typed props reference current DTOs. Money display changes reuse reviewed exact conversion or retain labelled IRR. Verify font provenance/license/version/hash when adding binaries; do not fetch arbitrary branding.
- **Test tier:** Tier 1. Meaningful keyboard/state/helper tests; affected lint/typecheck/build, rendered palette contrast, font-loaded/fallback and 320px reflow; targeted component screenshots.
- **Visual/semantic validation:** token IDs/values match accepted revision, no page-local colors, native semantics, full Persian/Latin/ZWNJ and large exact prices. Record intentional deviations in canonical docs.
- **Accessibility acceptance:** visible unobscured focus, labels, 44px action targets, keyboard states, text spacing/zoom, reduced motion, status/error behavior and representative screen-reader checks.
- **SEO acceptance:** no critical content moved to client-only boundaries, no path/metadata/caching change; one-main/H1 composition remains possible.
- **Definition of Done:** scoped foundation components and all applicable states pass; token/font decisions and approved implemented baseline recorded; no business rules/dependency upgrades or Admin design invented. New authorization is required to begin 06C.

## 06C - Storefront Shell

- **Scope/components:** Header, MainNavigation, compact category drawer, available MobileNavigation destinations, SearchEntry capability gate, Breadcrumb and Footer compositions per [shell](../design/storefront-shell-spec.md).
- **Likely files:** apps/storefront/app/layout.tsx and current route/shell renderers/styles; app-local navigation components. Preserve gateway/API client boundaries and existing paths.
- **Backend dependencies:** storefront.navigation plus current route resolver. Full recovered Search requires separately authorized public Search/results support. Cart/Account stay absent until their own features. Footer uses verified real content/links.
- **Test tier:** Tier 2 scoped shell/navigation tests; no unrelated owner/worker retest.
- **Visual/semantic validation:** wide/compact/medium header, drawer open/closed, sticky/safe-area/keyboard behavior, real destinations, text identity if logo unavailable; no dead Search input or fake count.
- **Accessibility acceptance:** skip link, named navigation/dialog, focus entry/trap/return, active route semantics, resize/scroll cleanup and no focus obstruction.
- **SEO acceptance:** navigation links present in server HTML; no staff surface in public Account; critical content remains server rendered.
- **Definition of Done:** supported shell behavior passes and release scope explicitly states any missing Search/Cart/Account/policy-content gates. Full target completion requires operational Search and all scoped destinations; supported subset may be accepted as such without claiming the whole recovered shell.

## 06D - Product Discovery / ProductCard

- **Scope/components:** ProductCard, ProductImage, Price, OriginalPrice, conditional DiscountBadge, Availability, ProductMeta, discovery layout primitives. QuantitySelector remains specified future-only.
- **Likely files:** apps/storefront/src/CommerceDocument.tsx and new app-local commerce presentation components/styles/tests. Preserve current imports and rendered behavior while extracting reusable presentation.
- **Backend dependencies:** current ProductCard/OfferView/MediaView aggregate fields; no per-card requests. Percentage discounts and advanced metadata remain unavailable unless separately supplied by approved contracts.
- **Test tier:** Tier 1 plus targeted current page render checks for data parity; isolated fixture screenshots.
- **Visual/semantic validation:** full names/links, restrained hierarchy, media contain/size, optional Brand, price/unit and distinct zero/unknown inventory; all cases in [card spec](../design/product-card-spec.md).
- **Accessibility acceptance:** link name/destination, no nested interactive controls, independent availability even if price absent, focus/target/zoom/mixed text.
- **SEO acceptance:** real Product anchors and current visible facts, no fabricated Offer/discount/review schema, no cache changes.
- **Definition of Done:** one reusable card architecture serves current routes; all valid data/failure states verified; no price/stock/filter calculation or purchasing capability introduced.

## 06E - PLP

- **Scope/components:** [PLP](../design/plp-spec.md) hierarchy, grid/count, Breadcrumb, Pagination, EmptyState/ErrorState; SortControl/FilterGroups/FilterChips/FilterDrawer only with working authorized query support.
- **Likely files:** apps/storefront/src/CommerceDocument.tsx and existing catch-all/page query plumbing and styles; app-local discovery components. Contract/runtime backend edits require a separately approved functional task, not visual scope.
- **Backend dependencies:** storefront.route/category; authoritative count/order/pageInfo/SEO. Full facets/sort and editorial category copy absent; no local substitute. API/SEO owners must define allowlisted query state before controls activate.
- **Test tier:** Tier 2 for current PLP route/status/freshness and enabled query behavior; do not run absent feature tests as fake success.
- **Visual/semantic validation:** wide sidebar if supported, compact full-screen filters, readable grid/chips/count; distinct empty/no-results/error; page-boundary screenshots.
- **Accessibility acceptance:** keyboard apply/cancel/remove, focus return, count announcement, long labels, drawer scroll/keyboard-safe actions.
- **SEO acceptance:** server H1/cards/count, real pagination and per-page canonical; full URL Back/Forward/filter state and noindex/self-canonical behavior when enabled; real 404/503.
- **Definition of Done:** authorized current or full discovery scope explicitly identified and verified; zero-stock Product remains discoverable by default; no silent filter/query/backend expansion.

## 06F - PDP

- **Scope/components:** [PDP](../design/pdp-spec.md) identity/gallery/primary facts/content sections, ProductMeta, Price/Availability, optional TrustBlock, accessible zoom/disclosure as scoped. No Add-to-Cart.
- **Likely files:** apps/storefront/src/CommerceDocument.tsx, current Product route/page metadata plumbing and app-local gallery/content/styles/tests; no owner/migration changes for layout.
- **Backend dependencies:** storefront.product/route current aggregate; simple SKU only. Structured health provenance/specification/related data need separate contracts and approved content; existing body remains preserved without new review claims.
- **Test tier:** Tier 2 for gallery, commercial/route states, metadata parity and focused page screenshots.
- **Visual/semantic validation:** wide two-region / compact stacked hierarchy, contained images, optional facts, no fake certification or final-payable claim.
- **Accessibility acceptance:** full H1, gallery keyboard/zoom close/return, disclosed text in HTML, warning access, unit-labelled composition tables, no sticky CTA overlap.
- **SEO acceptance:** one current DTO for SSR/body/meta/escaped JSON-LD, actual 404/503/aliases, no Offer while payable unresolved.
- **Definition of Done:** current informational PDP is coherent and validated in all current states; unsupported modules omitted with tracked data gates, existing useful body preserved and no purchase workflow enabled.

## 06G - Homepage

- **Scope/components:** [Homepage](../design/homepage-spec.md) value proposition/single campaign, category/need shortcuts, justified Product collections, TrustBlock, governed-content cards and Footer using prior components.
- **Likely files:** apps/storefront/app/page.tsx, root commerce renderer and app-local section components/styles/tests. Exact existing file ownership is reinspected when phase starts; paths here are likely scope, not rename instructions.
- **Backend dependencies:** navigation exists; home aggregate/curation/need landings/editorial pipeline do not. Require approved first-party composition and data support, real rank definitions, governed copy/media/policy links before sections are enabled. No fake production arrays or UI-owned ranking.
- **Test tier:** Tier 2 for approved section compositions, optional empty/failure, campaign validity and current Product data; measure performance in the implementation phase if changes affect its budget.
- **Visual/semantic validation:** one dominant campaign at most, clear hierarchy, stable images, grid collections, truthful trust/author information; graceful absence of optional modules.
- **Accessibility acceptance:** H1/section structure, keyboard links, mobile Search when operational, readable authorship, no autoplay or hover-only discovery.
- **SEO acceptance:** real approved landing/Product/content links and SSR H1; schema only for corresponding visible facts; no invented SEO landing/indexability policies.
- **Definition of Done:** every enabled section has authoritative real data and approved content, empty behavior and baseline coverage; unresolved composition means the full Homepage phase cannot claim complete, even if the shell renders correctly.

## Admin and later work

Admin retains [operational principles](../design/admin-ux-principles.md) and needs a separately authorized final visual brief. Do not treat Storefront tokens as approved Admin design. Cart/Checkout/Payment/customer accounts, advanced Search/variants, general Admin operations and production legal/content/deployment decisions remain separate tasks. Every phase updates project status, component/state coverage, documented assumptions and intentional baseline changes without altering historical source bytes.
