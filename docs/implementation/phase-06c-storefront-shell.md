# Phase 06C Storefront shell

Date: 2026-09-16. Authority: [preserved request](phase-06c-request.original.txt). Initial audit was recorded before runtime edits. Expected/observed branch: `phase/06c-storefront-shell`; clean working tree; Phase 06B baseline HEAD `9b8b6f6fff0e05d9826870de0ee2fbb603a9096d` (with preceding foundation commit `3b23a91`). No branch change, commit or deployment.

## Existing Phase 05 Shell

Observed: root layout supplies fa/rtl, foundation CSS and a plain text Home link in a header. Each route owns its main. No footer, skip link, drawer, icons, logo/font binaries or client boundaries. `public/functional.css` shares header/main geometry and styles page navigation globally.

## Existing Routes

| Destination | Classification | Current behavior |
| --- | --- | --- |
| `/` | Functional current route | Server-rendered category directory from `storefront.navigation`; empty state only after successful empty response |
| `/[...segments]` | Functional current route resolver | API-owned Product/Category paths; aliases redirect; Brand and unsupported queries rejected; actual 404/503 retained |
| `/foundation` | Functional technical route | Existing noindex liveness page, excluded from public navigation |
| Search, Cart, Account, help/policy pages | Future planned / unavailable | No executable public routes or verified content; no links authorized |

## Existing Navigation Capabilities

Confirmed in `packages/api-client/src/commerce.ts`, generated NavigationView and `apps/api/src/workflows/storefront.ts`: `storefront.navigation` returns category IDs/names/paths/parentIds, with empty brands/links. Taxonomy reads active categories ordered by position,id, rejects more than 200, and navigation includes only categories with owner routes. It is authoritative for the existing directory. It does **not** identify featured menu entries or a compact, strategically approved selection; active status/position alone is not merchandising approval. Brand routes are not supported by the current page resolver. The documented public Search operations are plans, absent from executable public contracts/handlers.

## Unsupported Future Capabilities

Search/results, Cart/count, customer identity, campaigns, featured category composition, verified legal/help/contact/social/trust content and approved logo/font assets. They remain gated; no placeholder controls, routes, notices implying service promises or invented taxonomy. Full recovered shell is PARTIAL pending an approved compact navigation selection contract/IA and functional public Search. Neither dependency is implemented in 06C.

## Behavior to Preserve

Existing directory content/order/links and empty-versus-failure distinction; exact PLP/PDP renderers, Money/stock, pagination, metadata/JSON-LD, request-local cache, query/status/alias handling and technical noindex route. Existing directory remains the API-backed discovery destination, rather than repeating up to 200 links on every page.

## Presentation to Replace

Plain header becomes a restrained text identity plus named primary navigation; shared page container becomes a reusable shell main with a stable skip target; add a small footer. No final Homepage, PLP or PDP composition.

## 06C Architecture

Implementation decision: a reusable pure server `StorefrontShell` composes Header, navigation, main and Footer. Each existing page supplies its server-known current path and page-owned content/H1. The root layout retains document/CSS ownership. Page composition avoids a pathname hook, middleware or client router state; the not-found and technical routes also receive the shell.

Navigation is intentionally limited static route composition: Home `/` and category directory `/#categories`. The latter targets the existing API-backed directory, not a new catalog API or UI taxonomy. No category is selected, sorted, renamed or copied into the shell. No shell API fetch means navigation failure cannot delay or break an otherwise healthy Product/Category page. Root directory failure still propagates to the existing no-store 503 gateway.

Two visible navigation links fit compact/medium layouts without an overlay. Native anchors remain reachable without JavaScript. A drawer and bottom navigation are deferred: the current destinations do not justify hiding links behind a modal or repeating Home in a fixed bar. Native dialog was evaluated; it adds focus/scroll lifecycle complexity without a required interaction in this supported subset.

The sticky recommendation is deliberately deferred. With no Search row and only two links, normal flow keeps enlarged text, anchor targets and keyboard focus unobscured, with no height measurement or client hydration. The header uses a stacked compact composition and a separate desktop nav row at the canonical 64rem boundary; gutters inherit 48/64/80rem foundation tokens. Footer stacks then aligns horizontally at 64rem. Safe-area padding uses CSS environment insets; no fixed overlays, motion or layout-dependent fetching.

Footer source decision: Daromarket text identity and the same two verified route destinations only. No claim of pharmacy credentials, license, authenticity, copyright ownership, hours, delivery/returns, contact or policies. NavigationView.links is currently empty; future content must be verified before rendering.

Implementation and executed checks are tracked in [validation](../testing/phase-06c-validation.md). Review screenshots are local candidates, never approved historical mockups. Human screen-reader, real-device safe-area and cross-engine checks remain separate.

## Files and foundation reuse

| Location | Responsibility |
| --- | --- |
| [StorefrontShell.tsx](../../apps/storefront/src/shell/StorefrontShell.tsx) | Pure server Header, labelled navigation lists, skip link, single main and Footer; optional server-known current path |
| [shell.css](../../apps/storefront/src/shell/shell.css) | Shell-only geometry, responsive composition, safe-area spacing and focus-target behavior; existing semantic tokens throughout |
| [root layout](../../apps/storefront/app/layout.tsx) | Retains fa/rtl, document metadata and CSS import order; no client boundary |
| Existing Home, catch-all, not-found and foundation routes | Compose shell and retain their own H1/data/SEO logic; Home adds the real `categories` fragment target |
| [functional.css](../../apps/storefront/public/functional.css) | Removes obsolete header styling and scopes legacy navigation styles to main; existing Product presentation retained |
| [shell tests](../../apps/storefront/test/shell.test.ts) and [test-only DTOs](../../apps/storefront/test/shell.fixture.tsx) | Landmark, current-state, destination and page fact preservation |
| [browser harness](../../scripts/foundation/test-storefront-shell.mjs) | Production renderer/gateway against isolated test-only transport; browser geometry/keyboard/SEO/status evidence |
| [offline validator](../../scripts/validate-phase06c.py) | Baseline/source/dependency preservation, exact catch-all behavior outside composition and documentation integrity |

Reuse: `ui-container`, `ui-cluster`, `ui-surface`, body/section type roles, 44px targets, focus/spacing/border/radius/palette/layer tokens. Button/IconButton/form/feedback primitives are unnecessary for navigation by ordinary anchors. No parallel primitives or foundation extensions. The existing visually-hidden utility is explicitly noninteractive; skip-link focus reveal is shell-specific. Main's focus ring is inset using the same foundation tokens because its container reaches the viewport edges.

No new `use client` file, hooks, navigation cache, dependencies, font/image requests, icons or state library. The root is not clientified. There is no dynamic header sizing, sticky overlap, modal lock or resize state to clean up. Home current state uses `aria-current=page`, weight and underline plus the selected surface; fragment/category/Product links are not falsely marked as Home. Non-home current-page context remains in the existing page title/breadcrumb rather than introducing a client path dependency.

Minimal integration correction: FoundationPage now supplies content only and its route supplies the shell/main. Its unit render assertion and the existing broad E2E's exact `<main>` regex now accept semantic attributes. No E2E assertion was removed, and the broad suite was not run. Product/Category renderer source is unchanged; catch-all differences are only the shell import/wrapper.

## Limits and Phase 06D dependencies

**Phase 06C: PARTIAL overall; implemented supported subset passes its targeted checks.** Missing compact category selection semantics prevent claiming the complete category-navigation target. Required dependency: an approved menu composition/selection rule (through the current navigation contract or explicitly approved IA), not an arbitrary first-N/featured list. Full recovered Search additionally needs a separately authorized public operation/results route. Footer policy/help/trust content, licensed font/logo assets and human visual/assistive-technology acceptance remain explicit gates.

Phase 06D Product Discovery/ProductCard is not started. The reusable server content boundary is technically available; phase progression remains blocked by the unresolved 06C target or explicit acceptance of this supported subset and separate 06D authorization. No ProductCard/final page/merchandising/commerce implementation was introduced.

## Accepted Supported Subset

**Phase 06C.1 approved scope closure, 2026-09-16: Phase 06C is Complete — supported Shell subset accepted (PASS).** Authority is the user's Phase 06C.1 scope-acceptance brief, SHA-256 `c229905a75f2fa5c0a339734124e92edd885fc69d405b83dc1f3ee1d8904cbbd`. This decision supersedes the earlier PARTIAL completion interpretation and the earlier Phase 06D progression blocker above; it does not rewrite the original audit, runtime evidence or capability availability.

| Capability | Accepted V1 scope |
| --- | --- |
| Home | Supported at `/`; accessible text identity and ordinary crawlable links |
| Category directory | Supported at `/#categories`; real target on Home, category labels/paths/order supplied by `storefront.navigation` |
| Search | Gated; public Search is a future capability dependency, not a Phase 06C completion requirement |
| Cart | Gated; no Cart link, quantity or invented state |
| Account | Gated; no customer identity or staff-login substitute |
| Mobile bottom navigation | Intentionally deferred; existing visible Home/directory navigation is accepted |
| Curated category menu | Intentionally deferred to a later merchandising/information-architecture decision |
| Footer | Minimal truthful identity/Home/directory scope accepted; enrichment requires authoritative content |

This is deliberate supported production scope, not unfinished Shell implementation. The current destinations are real, usable across pages and do not simulate unavailable services. Search, Cart, Account, category merchandising, Homepage and Product Discovery are separate feature responsibilities. Neither implementing them nor showing inert controls is required to close Phase 06C. The original manual accessibility, real-device and visual-review limitations remain documented; scope acceptance is not pixel approval or full WCAG certification.

### Current V1 Shell Navigation

Persistent Shell destinations must satisfy **all** of these rules:

1. A real route exists.
2. The destination is production-capable within the accepted stage scope.
3. Its label has an unambiguous meaning.
4. It is useful across Storefront pages.
5. It requires no fabricated state.
6. SEO-relevant destinations use real crawlable anchors.

Current qualifying destinations are **Home** and **Category directory** only. The directory is an existing route/fragment backed by Catalog's public navigation response; the Shell does not own its taxonomy or ranking. The technical noindex foundation route is not public navigation. Accepted stage scope does not assert that deployment, expanded commerce or production operational gates are complete.

### Future Curated Navigation

Before curated category navigation is enabled, define an explicit selection/ranking contract and its owner. Catalog hierarchy, business merchandising, customer demand, SEO strategy and campaign state may be potential future inputs; none is selected as a ranking policy here. Do not hardcode featured categories, take an arbitrary first-N subset or infer strategic priority from active status/position. Undefined curation remains absent.

### Search and architecture extensibility

Search remains important and gated until a real public operation and results route exist. `StorefrontShell` already separates its Header identity/navigation regions from the page-owned main content, with CSS composition at the canonical breakpoint. A future Search entry can be composed in the Header and its results inside the existing main boundary while retaining server-owned shell structure. Any necessary interactive behavior can be isolated when authorized; the root need not become a client component and no new app/package/state architecture is required. Future layout/focus/responsive integration still needs scoped design and tests. No empty Search slot, SearchInput or route is created by this closure.

### Footer and mobile deferrals

The current minimal Footer is accepted. Legal pages, pharmacy/license details, contact/social links, return/shipping promises and service hours require verified content before enrichment. Mobile bottom navigation remains deferred until operational high-priority destinations justify it; the recovered Home/Search/Cart/Account direction does not authorize fake tabs. These deferrals are approved scope decisions, not Phase 06C failures.

### Mandatory next planning gate: 06D.0

**Ready for 06D.0 — Product Discovery & ProductCard Business Rules Closure only.** Do not start that gate automatically, and do not proceed directly to ProductCard implementation. Before separately authorized 06D implementation, explicitly resolve:

- ProductCard information hierarchy, availability presentation and discount presentation.
- Product badges, including the meanings and evidence for New, Bestseller, Popular and Featured if used.
- Related/recommended semantics and ordering/ranking ownership.
- Which supplied fields belong to Catalog, Pricing and Inventory, preserving their existing owner contracts.

Undefined labels, badges, recommendations and ranking features remain absent. This section records required decisions; it neither resolves those business rules nor starts 06D.0 or 06D. See [closure validation](../testing/phase-06c-validation.md#phase-06c1-scope-closure).
