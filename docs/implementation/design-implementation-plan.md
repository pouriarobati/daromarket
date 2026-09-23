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
- **Backend dependencies (historical 06B scope):** none new. Typed props reference current DTOs. That foundation phase preserved the functional renderer's IRR behavior; this is not the 06D ProductCard target. The corrected 06D contract below requires Toman and resolution of its utility prerequisite. Verify font provenance/license/version/hash when adding binaries; do not fetch arbitrary branding.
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

**06D closure, completed 2026-09-17: PASS.** The [business contract](../product/product-discovery-contract.md), [decision matrix](../product/product-discovery-decision-matrix.md) and [DDR-0002](../decisions/design/0002-product-discovery-semantics.md) remain the semantic authority; [implementation](phase-06d-product-discovery.md) and [validation](../testing/phase-06d-validation.md) record the completed runtime scope. Phase 06E is the next separately authorized page phase and does not start automatically.

- **Scope/components:** one canonical ProductCard, contained ProductImage, Price from exact authoritative IRR through the central Toman presentation utility, with optional neutral comparison text, independent Availability, optional Brand and a reusable discovery list/grid using existing foundations. No prior-price strike or DiscountBadge. No speculative component variants or structured metadata absent from the DTO.
- **Implemented files:** apps/storefront/src/CommerceDocument.tsx and app-local presentation styles/components/tests; existing root browser harness only as necessary. The bounded reusable presentation utility is implemented app-locally within existing allowed architecture; no new workspace was introduced. No API/backend/Admin/database/migration/dependency changes. Keep PDP layout/behavior intact; avoid changing its shared renderer accidentally during extraction.
- **Data boundary:** reuse generated ProductCard from CategoryPage.items and the same API response; no new endpoint, per-card request, frontend offer selection/ranking/count, projected price/stock or mutable cache. Simple SKU only. Data contract PASS; Storefront money-presentation prerequisite P1 is resolved by the tested app-local exact utility following the existing Money contract. No float math, ProductCard-specific conversion or duplicate rounding policy; no public IRR workaround. The implemented pure app-local presentation utility consumes allowed generated Money types without a new workspace or owner import; no unresolved architecture decision remains for this scope.
- **Current PLP integration:** the existing CategoryContent item article loop now uses the canonical card and semantic list/grid with unchanged real items/order/count/pageInfo. Apply only the grid geometry needed to exercise the primitives. Retain breadcrumb, H1, count, existing previous/next anchors, route/query policy, metadata and empty/error handling. No page hierarchy, filters, sort controls, facets, pagination redesign or sidebar; final PLP belongs to 06E.
- **Ownership clarification:** `updated_at DESC, id DESC` is observed current backend fallback ordering only, with no business/merchandising/popularity/New/SEO ranking meaning. Catalog owns Product identity/slug data; routing/SEO policy determines canonical URLs through the existing guarded route contract. ProductCard uses supplied order and path without duplicating either policy. No storage or identity migration.
- **Implemented presentation behavior:** availability renders independently when selling is null; optional comparison displays only when strictly greater and valid; malformed optional values have safe omission. Essential malformed identity fails through the existing page boundary, never local filtering with inaccurate totals. No owner logic changes.
- **Future-surface boundary:** Home/Search may later reuse this same input/card after their own authoritative collection/ranking contracts. No Home/Search integration, fake Product arrays, related/alternative/recommended section or curation logic in 06D.
- **Test tier:** Tier 1 plus targeted existing category render/route checks. Meaningful cases: Brand null/present, full long Persian/ZWNJ/Latin title, image present/null/failed/invalid dimensions, exact IRR-to-Toman conversion/localization including M35-19 large values, generic fractional Toman without rounding, repeated formatting without mutation, zero/invalid/unpriced selling, valid/equal/lower/invalid comparison, all inventory states independently of price, zero-stock retained, nonapproved eligibility, required identity failure, and no unsupported CTA/badge. Test fixtures remain isolated; validate integration against the real existing listing API without production seed data.
- **Accessibility/responsive acceptance:** one named canonical anchor, semantic list/article/heading, no nested interaction or duplicate announcements, safe image alt, labelled exact prices/status, 44px target/focus, forced colors, keyboard/no-JS, RTL, 320px reflow/200% text and both sides of 48/64/80rem. Reuse existing browser tooling; report any manual AT/device limitations honestly.
- **SEO/data acceptance:** same initial SSR facts and request-local aggregate; unchanged zero-stock 200, nonpublic/out-of-range 404, redirects, API outage no-store 503, canonical pagination and page-owned metadata/JSON-LD. No fabricated final-payable Offer or reviews.
- **Executed verification:** affected lint/typecheck, 20 component/render tests, Storefront production build, dedicated nine-viewport Product Discovery browser checks, existing 13-viewport Shell regression, workspace boundaries and offline 06D validation pass; broaden only for demonstrated cross-cutting risk. No automatic full backend/worker/Outbox/S3/migration suite for unchanged owners. Record reviewed visual candidates without claiming recovered pixel or human approval.
- **Explicit exclusions:** Cart/purchase/quantity/wishlist/compare/quick view, analytics capture, medical claims, New/Bestseller/Popular/Featured/Recommended/Special Offer/Campaign/Exclusive/limited-stock badges and frontend discount math. Phase 06C deferrals remain separate: public Search, curated category navigation, Cart, Account, mobile bottom navigation and expanded Footer.
- **Definition of Done:** satisfied for the authorized 06D scope. One reusable card and bounded current-list integration pass truthful-state, owner-boundary, SEO/accessibility/responsive and tested P1 Toman checks. Manual AT/device/cross-engine/pixel approval limitations remain explicit. Do not begin 06E automatically.

## 06E - PLP

**06E closure, completed 2026-09-20: PASS for the supported PLP subset.** [Implementation](phase-06e-plp.md) and [validation](../testing/phase-06e-validation.md) record the delivered runtime scope. Full facets/sort remain a separate functional/API/SEO gate rather than an incomplete hidden control set.

- **Delivered components:** [PLP](../design/plp-spec.md) hierarchy, breadcrumb, one Category H1, localized authoritative result count, canonical ProductCard grid, successful EmptyState and server-rendered Pagination/current-page context.
- **Implemented files:** existing Category renderer and catch-all query plumbing plus app-local PLP CSS/tests and the existing production shell/browser harness. No backend/API/database/Admin/migration/dependency change.
- **Backend boundary:** `storefront.route` and `storefront.category` remain authoritative for route identity, count/order/pageInfo/SEO. Facet-shaped response data does not activate predicates. Editorial Category copy remains absent.
- **Query ownership:** Category accepts only its current `page` state and rejects `selectedSkuId`; Product rejects `page` and retains `selectedSkuId`. Unknown keys/arrays remain 404.
- **Test tier:** Tier 2 targeted Storefront tests/build/browser. 23 Node tests pass; production shell/PLP browser checks cover page 1/2, canonical, empty state, query/status handling and 320/390/768/1024/1280 geometry; Product Discovery regression remains green.
- **Accessibility/responsive:** native crawlable pagination, `aria-current`, named pagination landmark, 44px link targets and no horizontal overflow. Manual AT/device/cross-engine/400% zoom remain limits.
- **SEO acceptance:** server H1/cards/count/pagination, backend-provided per-page canonical, real 404 and no-store 503 preserved. No client-only filtering or indexable facet URLs were invented.
- **Definition of Done:** satisfied for current supported scope. Zero-stock Product remains discoverable by default and no silent filter/query/backend expansion exists. Full filters/sort require a separately approved request contract.

## 06F - PDP

**06F closure, completed 2026-09-22: PASS for the current informational one-SKU PDP scope.** [Implementation](phase-06f-pdp.md) and [validation](../testing/phase-06f-validation.md) record the delivered runtime scope. Interactive variants/purchase/trust/health/related modules remain separate capability gates.

- **Delivered components:** [PDP](../design/pdp-spec.md) identity, one H1, optional Brand, server-rendered safe gallery/fallback, primary facts, exact Toman base price, truthful comparison, independent availability, purchase-disabled state and preserved existing body content.
- **Implemented files:** current Product renderer plus app-local PDP presentation/styles/tests and the existing production browser harness. No API/backend/database/Admin/migration/dependency or client-boundary change.
- **Backend boundary:** `storefront.product`/route and the current one-SKU aggregate remain authoritative. `options` is not promoted into a selector; unsupported SKU shape fails closed. `consumerPayable` remains null and no final payable/Offer/purchase action is invented.
- **Money/media integrity:** central 06D IRR→Toman helpers are reused; invalid selling is unavailable rather than zero. Media requires safe HTTP(S) URLs, dimensions and supported MIME before rendering; malformed/missing media keeps a stable text fallback.
- **Content governance:** current allowlisted body remains visible with semantic headings/lists, but is not relabelled as clinically reviewed. Trust/service, dosage, certification and recommendation claims are omitted without owned data.
- **Test tier:** Tier 2. 29 Node tests pass; production browser evidence covers 320/390/768/1023/1024/1280, 64rem one→two-column transition, 320px/200% text reflow, canonical/JSON-LD parity and route/status behavior. Product Discovery regression remains green.
- **SEO/accessibility:** critical Product facts/body remain server HTML; one H1; named media region/fallback; no purchase controls; backend canonical and escaped JSON-LD parity preserved; real 404/503/alias behavior unchanged.
- **Definition of Done:** satisfied for the current informational scope. Interactive gallery/variants, related Products, governed trust/health modules and Cart/Checkout require separately approved contracts.

## 06G - Homepage

**06G closure, completed 2026-09-22: PASS for the supported Homepage category-discovery subset.** [Implementation](phase-06g-homepage.md) and [validation](../testing/phase-06g-validation.md) record the delivered runtime scope. The fuller recovered Homepage remains gated by executable composition/content contracts.

- **Delivered components:** [Homepage](../design/homepage-spec.md) identity/H1 plus Category shortcuts from `storefront.navigation`, with a successful empty state. Existing Shell/Footer remain unchanged.
- **Data boundary:** every API-supplied Category is rendered in source order with its supplied path. No `storefront.home`, hard-coded Product array, frontend sort/filter/slice, curation, ranking or generated slug exists.
- **Explicit omissions at 06G closure:** public Search, campaign/value-proposition content, Shop-by-need, Product collections, trust/service facts and governed content cards were absent because their executable contracts/data ownership were absent. Product-only public Search has since been implemented in Phase 07; the other omissions remain gated.
- **Test tier:** Tier 2. 32 Node tests pass; production Home/Shell browser checks cover 320/390/768/1024/1280, 1/2/3/4/5 columns, 44px links, no overflow, no-JS and 320px/200% text. Product Discovery regression remains green.
- **Accessibility/responsive:** one H1, one Category section heading, named native navigation, semantic list/links and successful empty state; no dead controls or client interaction.
- **SEO acceptance:** H1 and Category anchors are server HTML. Existing Home title/robots are preserved. Root canonical/editorial metadata are not invented because backend SEO owns canonical/index policy and no executable Home SEO/composition DTO exists.
- **Definition of Done:** satisfied for the supported category-discovery subset. Fuller Home modules require separately approved executable contracts. At 06G closure no Phase 07 was defined; post-06G prioritization subsequently selected product-only Public Search.

## 07 - Public Product Search

**Phase 07 closure, completed 2026-09-23: PASS for the supported product-only Search subset.** [Implementation](phase-07-public-search.md) and [validation](../testing/phase-07-validation.md) record the delivered runtime scope.

- **Delivered capability:** `storefront.search.products`, `fa-search-v1` normalization, deterministic exact/prefix/tsvector retrieval and authoritative ProductCard hydration.
- **Storefront:** dynamic SSR `/search`, one native GET Search entry in the Shell, explicit empty/no-results/results states, query-preserving pagination and canonical ProductCard/Toman reuse.
- **SEO:** ordinary Search result URLs are `noindex,follow`; no Search canonical, sitemap expansion or indexable query landing policy is invented.
- **Data ownership:** Search projection remains derived retrieval state; Catalog/Pricing/Inventory/SEO remain authoritative for public Product facts and sale-related data.
- **Current supported terms:** Product title, active Brand/Category names and enabled SKU codes. Alias vocabularies, attribute-display terms and advanced option labels require later executable data support.
- **Explicit exclusions:** autocomplete/suggestions, typo/fuzzy relevance guarantees, facets/filter application, sort controls, content Search, analytics/personalization and paid/curated ranking.
- **Validation:** contract generation, API/Storefront lint+typecheck+tests, real migration/integration suite, production build and dedicated Chrome Search browser evidence pass.
- **Definition of Done:** satisfied for the authorized product-only Search subset. At Phase 07 closure no Phase 08 was inferred; post-07 prioritization subsequently selected bounded server-side price sorting.

## 08 - Product Discovery Sorting

**Phase 08 closure, completed 2026-09-23: PASS for the supported server-side price-sorting subset.** [Implementation](phase-08-discovery-sorting.md) and [validation](../testing/phase-08-validation.md) record the delivered runtime scope.

- **Delivered capability:** `priceAsc` and `priceDesc` for Category and product Search only; ordering occurs in PostgreSQL before pagination using the minimum current enabled-SKU base/sellable IRR amount, unpriced Products last and Product ID tie-break.
- **Default behavior:** Category preserves its existing backend fallback without calling it New/Newest. Search without explicit price sort preserves Phase 07 relevance retrieval.
- **Storefront:** one shared server-compatible `DiscoverySort` with native links; applying sort resets to page 1 and pagination preserves sort/query state. Product routes reject sort.
- **SEO:** sorted Category variants are `noindex,follow` with deterministic self canonicals. Search keeps the existing noindex policy.
- **Preservation:** no migration, dependency, ProductCard money logic, Admin or client-side commerce authority is introduced.
- **Explicit exclusions:** facets/filters, availability/Brand/attribute/discount controls, explicit newest semantics, merchandising ranking, Cart/Checkout and production-scale sort SLO claims.
- **Validation:** contracts, API/Storefront lint+typecheck+tests, 7/7 real integration tests, production build and Chrome Shell/Search/Product Discovery browser suites pass.
- **Definition of Done:** satisfied for this bounded sorting subset. Continue through post-08 capability prioritization before activating another large domain.

## 09 - Brand PLP

**Phase 09 closure, completed 2026-09-23: PASS for the supported Brand archive/listing subset.** [Implementation](phase-09-brand-plp.md) and [validation](../testing/phase-09-validation.md) record the delivered runtime scope.

- **Delivered capability:** executable `storefront.brand` aggregate for active routed Brands and their current published Products.
- **Storefront:** resolved Brand routes render one H1, authoritative result count, canonical ProductCards, explicit empty state and crawlable pagination.
- **Sorting:** Brand reuses the Phase 08 `priceAsc` / `priceDesc` contract before pagination; the unsorted fallback is preserved without a “newest” claim.
- **SEO:** unsorted pages use route-owned metadata/canonical/indexability; sorted variants are `noindex,follow` with deterministic self canonicals.
- **Data ownership:** Catalog owns Brand/Product association; ProductCard commercial facts remain hydrated from existing Catalog/Pricing/Inventory/SEO owners.
- **Preservation:** no new migration, dependency, client-side commerce authority, Search behavior, ProductCard money semantics or Admin change.
- **Explicit exclusions:** Brand facets/filter UI, Brand logo/editorial merchandising, Home Brand modules, wider facets, Cart/Checkout and production-scale Brand SLO claims.
- **Validation:** contract generation, API/Storefront lint+typecheck+tests, 7/7 real integration tests, production build and Chrome Shell/Search/Product Discovery suites pass.
- **Definition of Done:** satisfied for this bounded Brand listing subset. Continue through post-09 capability prioritization before activating another large domain.

## 10 - Homepage Brand Discovery

**Phase 10 closure, completed 2026-09-23: PASS for the supported Homepage Brand-discovery subset.** [Implementation](phase-10-home-brand-discovery.md) and [validation](../testing/phase-10-validation.md) record the delivered runtime scope.

- **Dependency closure:** Phase 09 made Brand archives executable; Home can now safely expose the existing `NavigationView.brands` destinations without dead links.
- **Delivered capability:** every API-supplied Brand renders in source order using the supplied path; no frontend sort/slice/ranking or slug generation.
- **Storefront:** one Brand H2 section, named native navigation and semantic list; Category and Brand discovery states remain independent.
- **Responsive/accessibility:** shared `.ui-grid` and existing control-size tokens; five-width 1/2/3/4/5-column reflow, No-JS navigation and 200% text regression pass.
- **Preservation:** no API/backend/database/migration/dependency or completed commerce-surface change.
- **Explicit exclusions:** Brand logo/curation, Home merchandising/SEO composition, filters/facets, Cart/Checkout and analytics effectiveness claims.
- **Definition of Done:** satisfied for this bounded Home Brand-discovery subset. Continue through post-10 capability prioritization before opening another large domain.

## 11 - Technical SEO Sitemap / Robots Foundation

**Phase 11 closure, completed 2026-09-23: PASS for the current Product / Category / Brand sitemap/robots subset.** [Implementation](phase-11-technical-seo.md) and [validation](../testing/phase-11-validation.md) record the delivered runtime scope.

- **Prioritization:** chosen ahead of Cart, Home composition and facets because current sitemap eligibility is already explicitly defined while those domains still have policy/contract blockers.
- **Authority:** Backend API derives membership from active owner route + `seo_metadata.indexable` + published/active owner lifecycle; Storefront does not query PostgreSQL directly.
- **Routes:** dynamic no-store `/robots.txt`, `/sitemap.xml` and `/sitemaps/{product|category|brand}/{page}` with deterministic 10,000-URL partitions.
- **Exclusions:** Search/facets/sorts/utilities/private pages are not sitemap candidates; Home/Content wait for executable SEO ownership; no `lastmod` is fabricated.
- **Failure behavior:** empty/out-of-range partitions 404; transient sitemap dependencies 503 rather than false empty membership.
- **Phase 10 correction:** real `storefront.navigation` now supplies active routed Brands; prior browser evidence had used Brand fixture data while the backend returned an empty Brand list.
- **Validation:** contract generation, API lint/typecheck + 8 tests, Storefront lint/typecheck + 45 tests, 7/7 real integration tests, production build and Chrome Shell/Search/Product Discovery suites pass.
- **Definition of Done:** satisfied for the current Product/Category/Brand technical SEO subset. Final SEO migration/redirect mapping, Search Console/deployment and additional owner kinds remain later gates.

## 12 - Brand Facet / Filter

**Phase 12 closure, completed 2026-09-23: PASS for the supported single-select Brand facet subset.** [Implementation](phase-12-brand-facet-filter.md) and [validation](../testing/phase-12-validation.md) record the delivered runtime scope.

- **Delivered capability:** optional active `brandId` filter on Category and product Search with bounded `BrandFacet` values.
- **Count semantics:** disjunctive Brand counts are computed from the unfiltered base result set; the active zero-result Brand remains visible with count `0` for recovery.
- **Storefront:** SSR/native `<details>` facet; selecting/clearing resets to page 1 while sort and pagination preserve Brand state.
- **SEO:** filtered Category variants are `noindex,follow` with deterministic self canonicals; Search retains its existing noindex policy; faceted URLs stay out of sitemaps.
- **Preservation:** no migration/dependency/Admin/ProductCard/PDP/Technical SEO authority change.
- **Explicit exclusions:** multi-select Brand OR, availability/attribute/discount facets, indexable faceted landings and facet caching/SLO claims.
- **Validation:** generated contracts, API/Storefront lint+typecheck, Storefront 50/50 tests, 7/7 real integration tests, production build and Chrome Shell/Search/Product Discovery suites pass.
- **Definition of Done:** satisfied for the bounded Brand facet subset. Next gate is SEO migration/redirect-map preparation.

## 13 - SEO Migration / Redirect Map Preparation

**Phase 13 closure, completed 2026-09-23: PASS for the evidence-bound migration-preparation subset.** [Implementation](phase-13-seo-migration.md) and [validation](../testing/phase-13-validation.md) record the delivered scope.

- **Inventory coverage:** all 89 preserved Phase 01 URL samples are represented one-for-one in a generated redirect disposition register.
- **Executable mapping:** only observed-equivalent `/sitemap_index.xml` → `/sitemap.xml` is activated in-app as a direct 308.
- **Continuity requirements:** observed HTTPS/non-www host normalization and sampled slash normalization are recorded for ingress/framework cutover verification rather than assumed locally.
- **Identity paths:** legacy Product/Category/Brand paths are preserve-first and require source identity exports before any owner-specific redirect/import decision.
- **Deferred mappings:** Search/shop, content/legacy landings and utility/account/checkout URLs remain deferred where target semantics/runtime or Q-SEO evidence is incomplete.
- **Quarantine:** the sampled test page and sitemap-listed 404 are explicitly quarantined/reviewed rather than silently redirected.
- **Preservation:** no API/database/migration/dependency/commerce change and no mass redirect import.
- **Definition of Done:** migration preparation is complete; Q-SEO-01/Q-SEO-02, source exports, ingress cutover and Search Console remain production-launch gates.

## 14 - Launch Preflight / Cutover Readiness

**Phase 14 closure, completed 2026-09-24: PASS for launch-preflight tooling; target production launch remains BLOCKED.** [Implementation](phase-14-launch-preflight.md) and [validation](../testing/phase-14-validation.md) record the delivered scope.

- **Executable gate:** `pnpm launch:preflight` validates static release invariants; `--environment` validates a supplied production configuration without dependency connections; `--assert-launchable` fails while Class-D owner gates remain open.
- **Security hardening:** identity lookup and encryption keys must now be distinct as well as valid.
- **Artifact evidence:** backend, Storefront and Admin OCI targets build from the exact digest-pinned Node 24.21.0 base and run as non-root `node` users.
- **Blocker authority:** `docs/deployment/launch-blockers.json` is machine-checked against the Phase 03.5 Class-D disposition; eight blockers are currently open.
- **Preservation:** no commerce/domain/schema/migration/Storefront/Admin feature behavior changes; no production deployment or secret/provider mutation.
- **Definition of Done:** preflight tooling is complete. Production activation is explicitly blocked until authoritative owners close the Class-D gates and staging/cutover evidence is executed.

## 15 - Staging Smoke / Recovery Rehearsal

**Phase 15 closure, completed 2026-09-24: PASS for staging/recovery tooling; real staging remains environment-gated.** [Implementation](phase-15-staging-recovery.md) and [validation](../testing/phase-15-validation.md) record the delivered scope.

- **Staging gate:** `pnpm staging:smoke` performs GET-only health/readiness, Storefront/Admin noindex and robots/sitemap continuity checks against explicit staging origins.
- **Safety:** staging requires `DARO_STAGING_CONFIRM=staging`, distinct HTTPS origins and does not log optional ingress authorization credentials.
- **Recovery gate:** `pnpm recovery:rehearsal` dumps only local `daromarket_test`, restores only into a closed temporary `daromarket_rehearsal_<pid>` database, compares critical row counts/readiness/FKs and always cleans up.
- **Evidence:** three staging harness tests pass; a real local PostgreSQL dump→restore rehearsal passes. Measured local duration is evidence only, not an RTO/RPO commitment.
- **Preservation:** no app/domain/schema/infrastructure/dependency/production-environment change.
- **Definition of Done:** tooling is complete. Real staging smoke, provider PITR, production RPO/RTO and real-data migration remain deployment/owner gates.

## Admin and later work

Admin retains [operational principles](../design/admin-ux-principles.md) and needs a separately authorized final visual brief. Do not treat Storefront tokens as approved Admin design. Cart/Checkout/Payment/customer accounts, advanced Search/variants, general Admin operations and production legal/content/deployment decisions remain separate tasks. Every phase updates project status, component/state coverage, documented assumptions and intentional baseline changes without altering historical source bytes.
