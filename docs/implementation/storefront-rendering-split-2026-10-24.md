# Storefront rendering split — 2026-10-24

Status: **Search CSR implemented and locally validated; broader ISR migration not implemented.**

## Scope and code behavior

- `/search` still parses and validates its query parameters on the server and emits a route-specific `noindex,follow` metadata policy.
- The server now renders the Storefront shell and `SearchResultsClient`, without fetching search results during the server render.
- The existing browser commerce client retrieves authoritative search results, cancels stale requests and renders the shared SearchResults/ProductCard presentation.
- No API contract, Search ranking, URL, feature flag, Cart/Checkout, Admin, or database behavior is changed.
- The local `DARO_STOREFRONT_RENDER_MODE=client` switch is retained for Home, Category, Brand and Product QA.

## Rendering policy and ADR constraint

The proposed public-page ISR design is **not yet safe to activate** by merely removing `force-dynamic`.

[ADR 0012](../decisions/0012-cache-strategy.md) explicitly rejects shared mutable commerce HTML/RSC/API caching at MVP. Storefront Home, PDP, PLP and Collection views embed mutable offers, availability and metadata/JSON-LD snapshots; `@daromarket/api-client` GET requests currently use `cache: 'no-store'`. Public pages also access request headers/cookies, and the root layout evaluates an operational kill switch. Therefore a simple page-level `revalidate` would either remain dynamic or risk invalid/stale commerce output.

A future ISR slice requires a separate approved, measured freshness budget and durable multi-replica invalidation/version contract, plus tests proving UI/meta/JSON-LD/offer parity, safe customer isolation and authoritative Checkout revalidation. A safer candidate is editorial-only content after mutation invalidation is proven; commerce snapshots must stay request-fresh until a stronger contract is accepted.

## Route-by-route audit (local main, 2026-10-24)

**SSR** below means request-time public HTML with the currently approved no-shared-mutable-cache policy. **CSR** means browser fetching of private, live or interaction-only data. **Mixed** does not authorize page-level ISR.

| Page / route (actual Next template) | Current behavior | Target policy | Reason / boundaries |
| --- | --- | --- | --- |
| Home `/` (`app/page.tsx`) | SSR; explicit local CSR opt-in | **SSR first content + CSR interactions** | Banner, CMS section order, collections and internal links benefit from rendered HTML; carousel, cart state and personalised state belong in browser. Do not turn Home into a blank client shell or enable ISR without invalidation. |
| Category directory `/categories` | SSR; local CSR opt-in | **SSR + CSR navigation** | Crawlable category links and direct discovery. |
| Category / subcategory PLP (catch-all) | SSR; local CSR opt-in | **SSR initial slice + CSR filters, sort and progressive grid** | Canonical, links and indexable listing visible to crawlers; preserve crawlable progression even if UI hides numbered controls. |
| Brand PLP (catch-all) | SSR; local CSR opt-in | **SSR initial slice + CSR refinements** | Brand metadata and product discoverability. |
| Product PDP (catch-all) | SSR including JSON-LD; local CSR opt-in | **SSR content + CSR purchase actions** | SEO title, canonical, description, variants and one internally consistent public offer snapshot; cart quantity, favourites and availability recheck are interactive. |
| Collection `/collection/[id]` | SSR; local CSR opt-in; currently noindex | **SSR initial content + CSR continuation** | Respect current noindex until an approved SEO/indexation decision; retain up-to-date offer/stock semantics. |
| Search `/search` | **CSR result fetch implemented**; server validates params and emits noindex | **CSR results + server metadata/URL guards** | Search is noindex, high-interaction and query-specific. Browser request remains cancellable. |
| Blog index `/blog` | SSR | **SSR** (editorial cache candidate later) | Crawlable article cards, descriptions, pagination. |
| Blog article `/blog/[slug]` | SSR and SEO/social metadata | **SSR** (editorial cache candidate later) | Article body, canonical and rich preview visible without JavaScript. |
| Blog category `/blog/category/[slug]` | SSR | **SSR** | Indexable topic landing when approved. |
| Blog tag `/blog/tag/[slug]` | SSR; noindex | **SSR now**, consider CSR only with explicit product/SEO review | Even noindex tag links currently provide discoverability; editorial invalidation not yet designed. |
| Login `/login` | Dynamic server shell + client form | **CSR personal flow + server shell** | OTP, validation, state, noindex. |
| Account `/account` | Dynamic shell + client page | **CSR private data + server shell** | Orders, shipments, reviews, wishlist, profile; never put personal data into shared SSR cache. |
| Cart `/cart` | Dynamic shell + client page | **CSR cart + authoritative backend validation** | Client cart UX, stock/price revalidation server-side at checkout. |
| Checkout `/checkout` | Dynamic shell + client form | **CSR form + backend calculations** | Address, Tapin/Tipax rates, coupon/payment; never trust client totals. |
| Checkout summary `/checkout/[id]` | Server ID guard + client summary | **CSR private status + server guard** | Auth/state-aware and noindex. |
| Local payment `/local-payment/[id]` | Environment/ID guards + client gateway | **CSR test-only** | Local mode only, not indexable or publicly enabled. |
| Foundation `/foundation` | Environment-aware server gate + client diagnostics | **CSR non-public diagnostics** | noindex, keep safe environment gates. |

## Shared components, administration and backend

| Area | Target |
| --- | --- |
| Header, navigation, category links, footer | Render non-personal link/content structure on server; search overlay, scroll animation, cart badge and account state on client. |
| Home banners / Mega banner / Banner List / collections / landings | SSR the first visible, public section payload in Admin-defined order; hydrate swipes, scroll, quick view and add-to-cart. Later below-fold section fetching is optional and must not hide critical links from crawlers. |
| ProductCard / PDP / QPDP | Server-render first public price/availability snapshot where public content is indexable; client quantity stepper, favourite toggle, QPDP modal and refresh. Reconcile only from an authoritative API state; avoid mismatched SEO/JSON-LD and visible price. |
| Search suggestions, autocomplete, sort/filter sheets and infinite scroll | CSR with cancellation, URL state and accessible loading/empty/error states. |
| Customer-specific favourites, orders, delivery tracking, notifications and cart badge | CSR (or authenticated request-scoped server rendering only if deliberately introduced); no shared cache. |
| Admin / Backoffice (Vite + React Router) | **CSR** across products, prices, inventory, collections, CMS, orders, customers, shipments, feature flags, roles, reports and settings. Security enforced by API authorization, not by client routing. |
| NestJS API, workers, PostgreSQL, payment/SMS/shipping providers | SSR/CSR classification does not apply. They remain server-side API/workers and authoritative commerce state. Never expose provider secrets or privileged operations to the browser. |
| Sitemap, robots, redirects, canonical and structured data | **Server-generated** with verified SEO state; search/private routes excluded as designed. |

**Home decision:** the proposed “Home does not need SSR” conflicts with the discovery/SEO requirement. We should keep its first public content server-rendered, while moving personal/interactable sections to CSR. The expensive part is not intrinsically SSR versus CSR: it is redundant upstream reads, waterfall latency and freshness guarantees. Evaluate those by trace and Core Web Vitals before changing the cache model.

## Validation

- Storefront production build: PASS.
- Storefront typecheck: PASS.
- Storefront lint: PASS.
- Storefront tests: 165 passed / 0 failed (including Search CSR route regression).
- Production Playwright Search browser gate: PASS; empty/results/filtered/no-results/outage states, 9 viewports (320–1920px), 200% text reflow, noindex, currency and pagination behavior.
- Existing Search browser fixture was aligned with current Home mocks and progressive result UI.
- API integration: 38 passed; migration validation: PASS; workspace E2E: PASS.
- Admin browser: 28 passed; UX browser audit: PASS; accessibility (14 viewports): PASS.
- Repository integrity: PASS; formatting: PASS; dependency audit: no known vulnerabilities.
- The initial combined `pnpm check` could not run E2E because new worktree-specific ignored `.local` profiles were absent. The profiles were staged from the existing, verified local-only settings and all remaining commands passed individually. Do not represent the interrupted combined invocation as a green `pnpm check`.
- No live production rollout or external provider call was made.
