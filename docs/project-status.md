# Project status

Updated: 2026-09-24.

## Current Phase

Phase 14: **Complete (PASS) for launch-preflight tooling; target production launch remains BLOCKED.** The repository now exposes `pnpm launch:preflight` for static release checks and `--environment` for fail-closed production configuration validation without dependency connections. A machine-readable blocker registry is synchronized with all eight current Class-D owner questions, and `--assert-launchable` intentionally returns non-zero until they are closed. Identity lookup/encryption keys are now required to be distinct. Backend, Storefront and Admin production Docker targets build successfully as non-root `node` runtimes from the digest-pinned Node 24.21.0 base. API lint/typecheck and 11 tests pass. No production deployment, DNS/ingress change, secret injection, migration execution or owner policy decision is claimed. See [implementation](implementation/phase-14-launch-preflight.md) and [validation](testing/phase-14-validation.md). **Next gate: owner closure of Class-D launch inputs and staging/cutover execution, or another independently safe capability.**

Phase 13: **Complete (PASS) for the evidence-bound SEO migration/redirect-map preparation subset.** The preserved 89-row Phase 01 URL inventory is now covered one-for-one by a generated migration disposition register: preserve, permanent redirect, ingress/path-normalization continuity, source-identity mapping required, functional/content/utility defer, or quarantine. Only the observed-equivalent `/sitemap_index.xml` alias is activated in-app as a one-hop 308 to `/sitemap.xml`; no Product/Category/Brand/content/search redirect is guessed. Q-SEO-01/Q-SEO-02, source identity exports, production ingress cutover and Search Console remain Class-D launch gates. See [implementation](implementation/phase-13-seo-migration.md) and [validation](testing/phase-13-validation.md). **Next gate: resolve migration evidence / production cutover inputs, or prioritize another non-blocked capability.**

Phase 12: **Complete (PASS) for the supported single-select Brand facet/filter subset.** Category and product Search now accept an optional active `brandId`, return a bounded `BrandFacet` with disjunctive counts, preserve a selected zero-result Brand for recovery, compose Brand state with Phase 08 price sorting/pagination, and keep filtered Category variants `noindex,follow` with deterministic self canonicals. Storefront tests pass 50/50, real integration passes 7/7, production build plus Chrome Shell/PLP/Search/Product Discovery suites pass. Multi-select Brand OR semantics, availability/attribute/discount facets, indexable faceted landings and production-scale facet caching/SLO remain gated. See [implementation](implementation/phase-12-brand-facet-filter.md) and [validation](testing/phase-12-validation.md). **Next gate: SEO migration / redirect-map preparation.**

Phase 11: **Complete (PASS) for the current Product / Category / Brand Technical SEO sitemap/robots subset.** The API now owns authoritative current sitemap membership from active route claims, indexable SEO metadata and public owner lifecycle; Storefront exposes dynamic no-store `/robots.txt`, `/sitemap.xml` and deterministic 10,000-URL owner partitions. Search/facet/utilities are excluded, `lastmod` is not fabricated, invalid partitions are 404 and transient sitemap dependency failures return 503. During this phase a Phase 10 integration gap was also corrected: real `storefront.navigation` now returns active routed Brands instead of fixture-only Brand data. Contract generation, API lint/typecheck and 8 tests, Storefront lint/typecheck and 45 tests, 7 real integration tests, production build plus Chrome Shell/Search/Product Discovery suites pass. Home/Content sitemap ownership, final SEO migration/redirect map, Search Console/deployment and production-scale sitemap SLOs remain gated. See [implementation](implementation/phase-11-technical-seo.md) and [validation](testing/phase-11-validation.md). **Next gate: post-11 capability prioritization.**

Phase 10: **Complete (PASS) for the supported Homepage Brand-discovery subset.** Home now renders every API-supplied Brand from `storefront.navigation` in source order using its supplied path, native SSR links, the existing responsive grid/tokens and No-JS navigation. Category and Brand discovery remain independent: Category-empty can still expose Brands, while an empty Brand set omits only the Brand module. Storefront lint/typecheck, 41 Node tests, production build and the Chrome Shell/Home browser suite pass. No API/backend/database/dependency change, Brand ranking, logo/editorial merchandising, Home SEO composition, facet activation or Cart/Checkout work is introduced. See [implementation](implementation/phase-10-home-brand-discovery.md) and [validation](testing/phase-10-validation.md). **Next gate: post-10 capability prioritization.**

Phase 09: **Complete (PASS) for the supported Brand archive/listing subset.** The API now exposes the normative `storefront.brand` page aggregate for active routed Brands and current published Products. Storefront resolved Brand routes render a server-side Brand H1, authoritative total, canonical ProductCards, explicit empty state, pagination and the Phase 08 `priceAsc` / `priceDesc` controls. Sorted Brand variants are `noindex,follow` with deterministic self canonicals; unsorted pages retain owner-route SEO. Contract generation, API lint/typecheck and 8 tests, Storefront lint/typecheck and 40 tests, 7 real integration tests, production build plus Chrome Shell/Search/Product Discovery browser suites pass. Brand facets/logo/editorial merchandising, broader filtering, Cart/Checkout and production-scale Brand SLOs remain gated. See [implementation](implementation/phase-09-brand-plp.md) and [validation](testing/phase-09-validation.md). **Next gate: post-09 capability prioritization.**

Phase 08: **Complete (PASS) for the supported server-side Product Discovery price-sorting subset.** Category and Search now accept only `priceAsc` / `priceDesc`, order by the minimum current enabled-SKU base/sellable IRR amount before pagination, place unpriced Products last, and use Product ID as a stable tie-break. Storefront exposes a shared SSR/native-link `DiscoverySort`; sort changes reset to page 1 and pagination preserves state. Category sorted variants are `noindex,follow` with deterministic self canonicals, while Search retains its Phase 07 `noindex,follow` policy. Contract generation, API lint/typecheck and 8 tests, Storefront lint/typecheck and 37 tests, 7 real integration tests, production build plus Chrome Shell/Search/Product Discovery browser suites pass. Facets/filters, explicit newest semantics, discount merchandising, Cart/Checkout and production-scale sort SLO remain gated. See [implementation](implementation/phase-08-discovery-sorting.md) and [validation](testing/phase-08-validation.md). **Next gate: post-08 capability prioritization.**

Phase 07: **Complete (PASS) for the supported product-only Public Search subset.** The API now exposes `storefront.search.products` backed by the synchronous PostgreSQL Search projection and `fa-search-v1`, then hydrates current ProductCard facts from Catalog/Pricing/Inventory/SEO owners. Storefront `/search` is dynamic SSR with a native GET Search form, explicit empty/no-results/results states, query-preserving pagination and `noindex,follow`; the canonical Phase 06D ProductCard/Toman boundary is reused. Contract generation, API lint/typecheck and 8 tests, Storefront lint/typecheck and 35 tests, 7 real integration tests, production build and five-width Chrome Search browser evidence pass. At Phase 07 closure, suggestions/autocomplete, fuzzy relevance, facets/sort, content Search, query analytics and indexable Search landing pages remained separate gates. Phase 08 has since activated only bounded server-side price sorting; the other gates remain deferred. See [implementation](implementation/phase-07-public-search.md) and [validation](testing/phase-07-validation.md).

Phase 06G: **Complete (PASS) for the supported Homepage category-discovery subset.** The root remains dynamic SSR and consumes the real `storefront.navigation` aggregate. One Home H1 and the Category module render every API-supplied Category in source order with real crawlable paths, an explicit successful-empty state and no client-side curation/ranking. At 06G closure, Search, campaign/value-proposition content, need landings, Product collections, trust/service claims, governed editorial content and Home SEO/composition metadata were gated. Storefront lint/typecheck, 32 Node tests, production build, five-width Home browser evidence plus 200% text reflow, Product Discovery regression, boundaries, audit and `python scripts/validate-phase06g.py` pass. See [implementation](implementation/phase-06g-homepage.md) and [validation](testing/phase-06g-validation.md). Product-only public Search has since been implemented in Phase 07.

Phase 06F: **Complete (PASS) for the current informational one-SKU PDP scope.** The Product route now has a dedicated server-compatible PDP presentation with one H1, optional Brand, safe media/fallback, supplied summary/body, exact IRR→Toman base-price presentation, truthful comparison, independent availability and a purchase-disabled explanation. The existing `ProductPage` remains the single request-local authority for identity, media, commercial facts, breadcrumb, metadata and JSON-LD. No selector is fabricated for the current one-SKU slice; Cart/quantity/checkout/final payable, related Products, trust/service claims and governed health-content provenance remain gated. Storefront lint/typecheck, 29 Node tests, production build, six-width PDP browser evidence plus 200% text reflow, Product Discovery regression, boundaries, audit and `python scripts/validate-phase06f.py` pass. See [implementation](implementation/phase-06f-pdp.md) and [validation](testing/phase-06f-validation.md). Phase 06G has since completed for the supported Homepage subset.

Phase 06E: **Complete (PASS) for the supported Production PLP subset.** The real Category route now composes breadcrumb, Category H1, localized authoritative total, the canonical 06D ProductCard grid, explicit successful-empty state and crawlable previous/next pagination with current-page context. Page 2 retains its backend canonical; invalid/out-of-range queries remain 404 and authoritative outage remains no-store 503. Query ownership is route-specific: Category accepts `page` but rejects `selectedSkuId`; Product accepts `selectedSkuId` but rejects `page`. No Filter/Sort/facet controls or editorial Category copy are fabricated because current request contracts do not support them. Storefront lint/typecheck, 23 Node tests, production build, targeted PLP/browser checks, Product Discovery regression, boundaries, audit and `python scripts/validate-phase06e.py` pass. See [implementation](implementation/phase-06e-plp.md) and [validation](testing/phase-06e-validation.md). Phase 06F has since completed for the current informational PDP scope.

Phase 06D: **Complete (PASS)** — Production Product Discovery & ProductCard. The 06D.0 semantic closure remains authoritative. P1 is resolved by a Storefront-local exact IRR→Toman presentation boundary using bigint/string arithmetic; one server-compatible generated-DTO ProductCard is integrated into the real Category listing with optional Brand, stable media/fallback, neutral valid comparison, independent availability, zero-stock retention and supplied canonical PDP paths. API order/count/pagination and PDP behavior remain unchanged. Storefront lint/typecheck, 20 Node tests, production build, nine-viewport Product Discovery browser checks, existing 13-viewport Shell regression, workspace boundaries and `python scripts/validate-phase06d.py` pass. No new dependency, API/backend/database/Admin/migration change, clientification or deployment. Manual AT/physical-device/cross-engine/400% zoom and pixel-baseline approval remain explicit limits. See [implementation](implementation/phase-06d-product-discovery.md) and [validation](testing/phase-06d-validation.md). Phase 06E has since completed as a supported PLP subset.

Phase 06C: **Complete — supported Shell subset accepted (PASS)** through Phase 06C.1 scope closure. The existing server Header/text brand, Home/category-directory navigation, main/skip boundary and minimal truthful Footer satisfy the accepted production stage scope. See [accepted subset and V1 navigation policy](implementation/phase-06c-storefront-shell.md#accepted-supported-subset) and [closure validation](testing/phase-06c-validation.md#phase-06c1-scope-closure). Original PARTIAL and runtime evidence remain preserved: eight Storefront tests, production build and 13-viewport browser checks passed in 06C, not rerun during this documentation-only closure. No runtime changes, new dependencies, commits or deployment. Manual accessibility/device/visual-review limitations remain documented. At the time of 06C closure, the next gate was 06D.0; that handoff is preserved as historical evidence and has since been completed through 06D.

At Phase 06C closure the deferred capabilities were public Search, curated category navigation, Cart, Account, mobile bottom navigation and expanded verified Footer content. Product-only public Search has since been implemented in Phase 07; the remaining items are still separate feature/IA/content gates rather than Phase 06C completion failures.

Phase 06B: **Complete (PASS)** - Production Design System & UI Foundations. Storefront-local semantic tokens, base/layout/RTL/focus styles, native controls and feedback primitives are implemented under the [06B brief](implementation/phase-06b-request.original.txt). See [implementation](implementation/phase-06b-ui-foundation.md) and [targeted validation](testing/phase-06b-validation.md). No new dependencies or client boundaries; Phase 05 commerce behavior remains unchanged. Font binaries and human assistive-technology/visual-baseline review remain documented limitations. No commit or deployment.

Phase 06A: **Complete after canonical specification recovery - Phase 06A.2 PASS**. Original Phase 06A remains **PARTIAL** in its preserved historical validation. The [06A.2 request](design/phase-06a2-request.original.txt) authorizes documentation only. R01 provides recovered product/UX direction; [canonical principles/index](design/canonical-design-principles.md), [tokens](design/canonical-design-tokens.md), [component/page specifications](design/canonical-component-spec.md) and [DDR-0001](decisions/design/0001-canonical-recovered-specification.md) define coherent Storefront behavior without missing mockups. Exact new visual values are Recommendations. [Revalidation](testing/phase-06a-validation.md#phase-06a2-revalidation) and [implementation plan](implementation/design-implementation-plan.md) establish 06B design-input readiness. No runtime/dependency change, automatic commit, branch switch or deployment. Admin final visual design remains Missing.

Phase 05: **Complete (PASS)** — first production Product vertical slice. Real staff authentication, Catalog, S3/Sharp media, separate Pricing/Inventory, SEO, transactional publication/Outbox and SSR Storefront are implemented. Final combined validation passed 22 Node tests, clean/upgrade schema and runtime boot, all builds, real Chromium E2E, formatting and audit. See [validation](testing/phase-05-validation.md), [conformance](testing/architecture-conformance-phase-05.md), [operations](implementation/phase-05-operations.md) and [scope](implementation/phase-05-scope.md). No commit or deployment was made; final visual sources remain unavailable.

Phase 04: Complete â€” Repository Bootstrap, Technology Compatibility Validation & Infrastructure Foundation.

**Phase 04 status: PASS.** The isolated Windows/Linux compatibility spike selected exact pins, the complete spike was deleted, final dependencies were installed clean from the frozen lockfile, and all foundation gates passed. Final Linux validation includes13 Node tests, real Chromium153.0.8010.12, all app builds, strict TypeScript6, lint, formatting and audit. Phase03/03.5 and the original20 ADRs remain preserved. See [final validation](testing/phase-04-validation.md), [compatibility](implementation/technology-compatibility.md) and [ADR conformance](testing/architecture-conformance-phase-04.md).

## Completed

- Phase 00 repository/reference foundation, design policy/manifest/coverage and approved first-party ownership constraint preserved.
- All Phase 00 files read; initial Phase 01 Git state clean at `5a0ad32`; no remotes configured or changed.
- Robots, sitemap alias/index, all 17 linked sitemaps, host/slash redirects and representative public surfaces inspected.
- 89 timestamped read-only captures: 69 HTML responses, 19 sitemap responses and one robots response. Nine additional isolated cart-session captures verified add/update/reload/checkout-view/removal; no checkout/order/payment submission.
- Human/CSV URL inventory, page types, IA, catalog/PDP/PLP/search, cart/checkout/customer/content and integration analyses.
- Business capability/flow/domain maps with observed and proposed responsibilities distinguished.
- Technical SEO findings and URL preservation candidates; no migration design.
- Functional, non-functional and first-party Admin requirements, open questions and traceability.
- [Executive summary](current-state.md), [validation record](testing/phase-01-validation.md), and [all 25 task checks](testing/phase-01-task-checklist.md).
- Phase 00/01 supplied briefs and source/design evidence preserved. The Phase 02 brief is also preserved byte-for-byte.
- Phase 02 started from clean Git commit `a43fd4c`; no remotes configured or changed, no repeat Daromarket crawl.
- [One technology baseline](architecture/technology-stack.md), [official version/support verification](architecture/technology-research.md), [qualitative evaluation](architecture/technology-evaluation.md), [target/context/application boundaries](architecture/target-architecture.md).
- Domain/data/transaction/payment/time, API/contracts, Storefront/SEO/cache, Persian search/jobs/media, security/auth/RBAC/audit and deployment/observability/recovery architecture.
- [20 ADRs](decisions/README.md), preserving approved ownership text; [fitness rules](architecture/fitness-rules.md), [97-requirement architecture trace](architecture/requirements-traceability.md), all [23 question impacts](architecture/open-question-impact.md) and [Phase 03 handoff](architecture/phase-03-input.md).
- Durable AGENTS instructions updated for the selected architecture and continuing no-implementation/design/business gates.
- [Phase 02 validation](testing/phase-02-validation.md) and [41-task coverage](testing/phase-02-task-checklist.md). The existing A11Y/I18N requirements now have evidence trace rows and are counted by the corrected validator; no requirement definitions changed.
- Subsequent documentation-only hardening: atomic OutboxEvent versus pg-boss execution, durable delivery/receipt/retry/dead-letter/retention contracts, explicit Persian Search Projection and authoritative commerce hydration, Storefront server â†’ API isolation, full Admin browser security and media partial-failure/race contracts.
- All 20 ADR revisit conditions reviewed; approved core retained. Phase 03 mandatory model coverage/unknown-rule deadlines and Phase 04 exact-version compatibility/lockfile gate are explicit. TypeScript 6.x remains initial compiler pending the 7.1+ API/ecosystem/no-regression gate.

- Phase 03 detailed domains/data/API/security/Search/Outbox and all97 design mappings completed; original23 questions and original validation preserved.
- Phase 03.5: [ten approved decisions](requirements/phase-03-5-decision-closure.md), exact [Money](contracts/money.md), minimal [Tax boundary](domain/tax.md), explicit stock-account creation, sale eligibility and seven role templates; [current question dispositions](requirements/open-questions.md#phase-035-disposition).
- [Post-closure revalidation](testing/phase-03-5-validation.md) records23 closure checks and24 new [pseudo-test cases](testing/phase-03-5-contract-cases.md). Offline checks only; no runtime claim.

## Blockers and unverified work

Phase 03 work recorded: [domain ownership/aggregate decisions](domain/domain-map.md); [table/type/null/key inventory](data/relational-model.md), [constraints](data/constraints.md), [indexes](data/index-strategy.md), [concurrency](data/concurrency.md); [Admin/Storefront schemas and operations](api/conventions.md); [permissions](security/admin-permissions.md), sessions/privacy; [Outbox events](contracts/events.md) and [Persian Search](contracts/search.md); [first product slice](implementation/product-vertical-slice.md) and [entry gates](implementation/phase-04-entry.md). All 97 requirements have design mappings and all 23 questions have owner/deadline/classification. See [Phase 03 validation](testing/phase-03-validation.md) and [24 checks](testing/phase-03-task-checklist.md) for verification and limits. Original Phase 03 started from clean `30c0f33`; Phase 03.5 continued its existing uncommitted files without reset. No prior architecture/ADR/source evidence was changed.

| Area                                         | Status / consequence                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Design input and visual assets               | Phase 06B foundations are implemented and validated from the canonical specification. Zero final PNG/Figma remain; captures await human baseline approval. Licensed font/logo binaries remain unavailable; system fallback/text identity are retained. Admin final visual design remains a dedicated gate. Home merchandising, advanced Search/facets and governed content still need actual data and scoped authorization. |
| Connected browser                            | Existing local Chrome/Playwright harness is available and Phase 06B/06C/06D targeted browser checks have run. Cross-engine, physical-device and full interactive future-feature verification remain separate.                                                                                                                                                                                                               |
| Cart/checkout limits                         | Anonymous add, quantity change, removal, same-session persistence, totals and populated checkout source verified. Browser UX, longer-term persistence, price/stock refresh, address-dependent delivery, coupon validation and final guest eligibility remain unverified.                                                                                                                                                    |
| Authenticated account/orders                 | No accounts, OTPs, or credential submissions; successful auth, addresses/profile/history/session behavior unknown.                                                                                                                                                                                                                                                                                                          |
| Payment and order execution                  | Deliberately not attempted. Zibal's checkout label was observed; active provider contracts, state transitions, reconciliation and refund policy require business evidence.                                                                                                                                                                                                                                                  |
| Business validation and operational data     | Approved parts are Resolved in [current questions](requirements/open-questions.md#phase-035-disposition); seven C, eight D, four E and four F dispositions remain explicit. Public evidence is not legal, migration or operational approval.                                                                                                                                                                                |
| Detailed model/contract freeze               | PASS for foundation and first Product slice after Phase 03.5; canonical IRR, single merchant/global SKU, SKU/location DB inventory, deterministic publication and40-capability staff contracts defined. Tax/reservation/Checkout/Payment and production/later decisions remain gated.                                                                                                                                       |
| Technology/provider integration verification | Families retained; mandatory Phase 04 exact-version compatibility spike and committed lockfile before any feature development. Iranian hosting/network/S3/OTLP access and operating costs remain procurement/deployment gates. Exact pins and final clean validation are PASS. Production procurement/network/deployment gates remain separate.                                                                             |
| Recovery/performance/retention               | Proposed targets are Recommendations; no RPO/RTO/SLO or legal retention commitment approved or experimentally achieved.                                                                                                                                                                                                                                                                                                     |

These are scope-specific evidence and production/feature gates. Phase 04 readiness is **PASS**: repository structure, compatibility method, database tooling/foundational interfaces and first-slice contracts are sufficiently defined. Phase04 compatibility and runtime checks have now passed. Phase 06A.2 canonical specification removes the mockup dependency for separately authorized Storefront foundations; Admin final visuals remain gated.

## Not Started

- Remaining Tax/Checkout/Payment/production/later-feature business approvals; actual named staff provisioning and operational configuration.
- Commerce domains beyond the completed first Product slice; no Cart, Checkout, Order or Payment implementation.
- Approved final Storefront/Admin visual design and broader production UX; functional first-slice screens are implemented.
- Customer authentication, payment integration and real capture; first-party staff password/TOTP sessions are implemented.
- Source-to-target migration/redirect mapping, production migration or infrastructure configuration.
- Storefront page implementation through the supported 06B→06G sequence plus Phase 07 product-only Search is complete: foundations, shell subset, Product Discovery, supported PLP, informational PDP, supported Homepage category discovery and SSR Product Search. Advanced Search (suggestions/fuzzy relevance/facets/sort/content), advanced variants, related Products, Home composition/SEO, campaigns/content/trust, Cart/Checkout/Payment and customer capabilities remain separate gates. Screenshot candidates still await human visual-baseline approval; final screenshot-to-source matching remains unavailable.

## Next Gate

**Post-07 capability prioritization.** The supported product-only Search capability is complete; there is no approved Phase 08. Before further implementation, select the next domain/capability and close its API/data/business/SEO/UX decisions. Candidate gates include full PLP discovery plus Search facets/sort, Home composition/SEO, Cart/Checkout, customer identity, broader Admin UX and SEO migration/deployment work. Do not infer priority or activate a large commerce capability without its business-policy closure.

## Phase07 delivered

- Product-only `storefront.search.products` API using the existing synchronous PostgreSQL Search projection and `fa-search-v1` normalization.
- Deterministic exact-title → title-prefix → simple-tsvector retrieval with Product ID tie-break; no merchandising or unmeasured typo-relevance claim.
- Current ProductCard facts hydrate from owner modules after retrieval; Search projection never becomes price/stock/sale authority.
- Dynamic SSR `/search`, native GET Shell Search form, explicit empty/no-results/results states, query-preserving pagination and `noindex,follow` policy.
- Canonical Phase 06D ProductCard/Toman presentation reused; no Search-specific money or availability logic.
- Contract generation, API lint/typecheck and 8 tests, Storefront lint/typecheck and 35 tests, 7 real integration tests, production build and five-width Chrome Search browser checks PASS.
- Suggestions/autocomplete, fuzzy relevance, facets/sort, content Search, Search analytics and indexable Search landing pages remain deferred.
- [Implementation](implementation/phase-07-public-search.md) and [validation](testing/phase-07-validation.md).

## Phase06G delivered

- Dynamic SSR Home composition backed only by `storefront.navigation`, with one H1 and a Category discovery module.
- Every API-supplied Category is rendered in source order with its supplied path; no frontend sort/filter/slice, curation or slug generation.
- Successful zero-category response has an explicit empty state; navigation outage remains the existing no-store/noindex 503.
- No fake Search, campaign, Shop-by-need, Product collection, Bestseller/New ranking, trust/license claim or governed content module.
- 32 passing Storefront Node tests; production build; Home checks at 320/390/768/1024/1280 plus 320px/200% text; Product Discovery regression; audit/boundaries/offline validator PASS.
- Existing global Home title/robots are preserved. Root canonical/editorial metadata are not invented because backend SEO owns canonical/index policy and no executable Home SEO DTO exists.
- [Implementation](implementation/phase-06g-homepage.md) and [validation](testing/phase-06g-validation.md).

## Phase06F delivered

- Dedicated server-compatible Product presentation with one H1, optional Brand, supplied summary/body and one-SKU fail-closed boundary.
- Exact central IRR→Toman base-price presentation, valid comparison only when greater, and availability independent from missing/invalid price.
- Safe ordered media rendering with absolute-URL/dimension/MIME guards and stable square fallback; no invented carousel/zoom.
- Explicit purchase-disabled state with no Add-to-Cart/quantity/checkout/final-payable claim; no fabricated health/trust/service content.
- 29 passing Storefront Node tests, production build, six-width PDP browser evidence plus 320px/200% text reflow, canonical/JSON-LD parity, Product Discovery regression, audit/boundaries/offline validator PASS.
- No dependency, API/backend/database/Admin/migration or client-boundary change. Local pinned Playwright E2E remains environment-blocked by the documented regional CDN 403; manual AT/device/cross-engine/400% zoom and human baseline approval remain limits.
- [Implementation](implementation/phase-06f-pdp.md) and [validation](testing/phase-06f-validation.md).

## Phase06E delivered

- Production Category hierarchy with breadcrumb, one H1, localized authoritative total, canonical ProductCard grid and explicit successful-empty state.
- Server-rendered previous/next pagination with current-page context and preserved per-page canonical.
- Route-specific query ownership: Category rejects `selectedSkuId`; Product rejects `page`; unknown/array queries remain rejected.
- No fake Filter/Sort/facet controls, client-side filtering, editorial Category copy, API/backend/database/Admin/migration/dependency change or client boundary.
- 23 passing Storefront Node tests; production build; targeted PLP checks at 320/390/768/1024/1280; existing 13-viewport shell and nine-viewport Product Discovery regression; audit/boundaries/offline validator PASS.
- Local pinned Playwright E2E remains environment-blocked by a regional CDN 403; manual AT/device/cross-engine/400% zoom and human baseline approval remain limits.
- [Implementation](implementation/phase-06e-plp.md) and [validation](testing/phase-06e-validation.md).

## Phase06D delivered

- Exact Storefront IRR→Toman presentation boundary with generated Money type, bigint/string arithmetic, Persian formatting and no new rounding policy.
- One server-compatible canonical ProductCard with optional Brand, stable media/fallback, neutral valid comparison, independent availability, zero-stock retention and canonical PDP navigation.
- Existing Category listing integrated as semantic list/grid without changing API order/count/pagination, route policy or PDP renderer.
- 20 passing Node tests; Storefront lint/typecheck/build; nine-viewport Product Discovery browser checks plus dedicated DPR2 source-selection boundaries; 13-viewport Shell regression; workspace/import and offline 06D validator PASS.
- No new dependency, API/backend/database/Admin/migration, client boundary, merchandising/ranking meaning or deployment. Manual AT/device/cross-engine/400% zoom and pixel-baseline approval remain explicit limits.
- [Implementation](implementation/phase-06d-product-discovery.md) and [validation](testing/phase-06d-validation.md).

## Phase06D.0 delivered

- Authoritative field/input/state, price/comparison/availability, zero-stock, badge, ordering and relationship decisions with explicit source inspection.
- Four-lens decision matrix, product/design decision record and precise 06D versus 06E handoff; no human sign-off or runtime implementation claimed.
- Current ProductCard/OfferView/MediaView and category/detail contracts are sufficient for simple-SKU discovery with authoritative IRR source data and mandatory Toman presentation. Documented the P1 utility prerequisite and optional/deferred gaps and existing presentation/schema limitations without changing runtime.
- Lightweight documentation/links/decision completeness, baseline/brief/source preservation, runtime/manifest/lockfile freeze and Git checks only; [validation evidence](testing/phase-06d0-validation.md).

## Phase06C.1 closure

- Accepted the existing Home/category-directory navigation and minimal truthful Footer; Search/Cart/Account remain gated and curated/bottom navigation deferred.
- Superseded the original PARTIAL completion interpretation while preserving the original report and all technical evidence.
- Updated five documentation files only; verified application/tooling diff and dependency/lockfile preservation. No runtime tests/build/browser harness rerun, commit or deployment.
- [Closure assessment](testing/phase-06c-validation.md#phase-06c1-scope-closure): PASS for supported Shell completion and readiness for 06D.0 planning only.

## Phase06C delivered

- Pure server shell with named navigation, accessible text Home link, stable single main/skip target and a small responsive Footer; no new client files or dependencies.
- Real Home and existing API-backed directory navigation without invented category selection, Search, Cart/count, Account or trust content.
- Eight Node tests; affected lint/typecheck/build; built renderer and gateway browser checks across 13 widths, no-JS navigation, keyboard/focus/contrast and targeted PLP/PDP/SEO/status preservation.
- [Original validation and manual limitations](testing/phase-06c-validation.md) remain historical; [06C.1 closure](testing/phase-06c-validation.md#phase-06c1-scope-closure) accepts the supported Shell subset as Complete (PASS). No human visual-baseline approval, full WCAG certification, commit or deployment claimed.

## Phase06B delivered

- Storefront-local canonical tokens, Persian/system typography fallback, responsive CSS layout, native controls, semantic feedback and accessibility utilities.
- Five passing Storefront tests, lint/typecheck/build, targeted production-CSS browser validation across 10 viewports, contrast/focus/keyboard/reflow checks, boundary and documentation validation.
- Zero dependency, API/domain/database/worker or Admin behavior changes. No final shell/ProductCard/PLP/PDP/Homepage or purchase flow.
- [Validation evidence and limitations](testing/phase-06b-validation.md); reviewed implementation candidates, no claimed recovered pixel match or full WCAG certification.

## Phase06A.2 delivered

- Recovered DOCX/Markdown provenance and ordered text comparison: 1,291 paragraphs match, sole cover-title omission documented; source bytes preserved.
- Canonical principles, explicitly recommended tokens, component/ProductCard contracts, shell/Home/PLP/PDP/mobile specifications and durable Admin UX principles.
- Responsive/states/accessibility/SEO requirements, obsolete historical decision filtering, current-vs-target mapping and 06B-06G dependency plan.
- Offline revalidation preserves original 06A PARTIAL evidence and unchanged runtime/lockfile; no runtime test suite executed.

## Phase05 delivered

- Five explicit migrations and 51 retained first-slice tables; no production reset or automatic Product/staff seed.
- First-party Argon2id/TOTP staff authentication, DB sessions, the exact 40-capability catalog, current authorization/CSRF/Origin, deliberate secure provisioning and audited revocation.
- Brand/Category/Product/simple SKU ownership; private S3 upload and sanitized Sharp manifests; immutable price revisions and Inventory movements; SEO and publication readiness.
- Atomic Product lifecycle/audit/Search projection/Outbox, real pg-boss delivery, fenced idempotent consumers, failure/retry/orphan cleanup and operator recovery.
- Functional Persian/RTL Admin and real SSR PLP/PDP, current price/stock/metadata, zero-stock discoverability, real 404/503 and immutable asset caching only.
- Full pinned Linux gate PASS: 15 unit/tooling/transport/component and seven integration tests, clean migration/runtime-boot runner and real Chromium E2E. Protected source/brief bytes and exact dependency pins preserved.
- [Known debt and operating limits](testing/phase-05-validation.md#remaining-debt-and-operational-gates) remain explicit; no final design, production operation, hosted CI or excluded commerce feature is claimed.

## Phase04 delivered

- Exact Node24.21.0, pnpm12.3.4 and TypeScript6.0.3; reviewed framework/runtime pins and a single logical pnpm lockfile.
- Three independent application roots and one API/worker backend artifact; technical SSR/Admin routing/health only.
- Strict environment validation, public/private separation, safe Problem Details/JSON logs, HTTP safeguards and stable OTel traces/metrics.
- Local PG18.6 and S3, runtime/migration/test-role separation, Kysely CLI, pg_trgm and pg-boss12.19.1 compatibility; no commerce migration or empty baseline.
- Enforced import/configuration boundaries,13 final Node tests, Chromium E2E, portable root commands, three non-root runtime Docker targets and a pinned CI wrapper.
- [Final audit](testing/phase-04-final-audit.json):0 known advisories. [Source checkpoint](testing/phase-04-final-checkpoint.json): exact lockfile/source hashes;85 input hashes preserved across Git filtering.
- Complete spike cleanup; final local services and data volumes preserved. No remote/commit/deployment, Product CRUD, fake commerce API/data, Marketplace architecture or invented production UI.
