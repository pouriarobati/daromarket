# Daromarket — responsive competitor review and UX implementation

Date: 2026-10-11

## Scope and evidence

The evaluated references were [Darukade](https://darukade.com/) and [Mosbat Sabz](https://mosbatesabz.com/).
Their public homepage, taxonomy, product/listing and editorial patterns were inspected via available public content. An automated Chromium inspection loaded both homepages at mobile (390px) and desktop (1440px) viewports with HTTP 200; complete visual screenshot assessment was blocked when the authorized desktop disconnected. This means **no pixel-parity or measured conversion claims**.

### Observed in Darukade

- A prominent search input, cart/account entry points and explicit category navigation.
- Category-oriented product discovery including beauty, supplements, sports supplements, mother/child and medical equipment.
- Curated product groups, promotions, product pricing/rating details and entry into the editorial magazine.

### Observed in Mosbat Sabz

- Public category and brand listing pages with filter/sorting interfaces, product details, availability, reviews and related content.
- Readily described order tracking/support, authenticity assurances, counseling and conditional location-specific delivery promises.
- FAQ and editorial destinations in desktop navigation.

Do not copy competitors' brand, price/promotional claims, delivery SLAs or unsupported medical counseling promises.

## Architectural decisions

### ADR-01 — One Persian font family

**Previous:** IRANSansXV local asset (WOFF2 and WOFF), plus a separately loaded Vazirmatn Variable package in both Admin and Storefront, declared as fallback in each CSS design token.

**Problem:** Redundant font network payload and potentially different line metrics if Vazirmatn appears during slow loading. Loading two font families was unintentional, not a typography requirement.

**Decision:** Use self-hosted `IRANSansXV.woff2` for body, headings and numeric values, with Tahoma/system fonts only as emergency fallback. Remove the separate Vazirmatn import and dependency from both apps, remove the unused WOFF assets, and update the pnpm lockfile. Retain fixed-size font preload in Storefront. Do not expose or redistribute licensed font files.

**Trade-off:** Older browsers without WOFF2 support fall back to the system family. No claim that layout shift is completely resolved until a real cold-cache visual test measures it.

### ADR-02 — Compact five-destination mobile navigation

Retain user-approved RTL order: `categories → cart → brand/home → blog → profile` and the source-approved mark.

- Reduce the visual mass of the floating center logo while preserving its home action.
- Active route has an explicit low-contrast colored state, not color alone.
- Preserve cart quantity badge, RTL, safe-area padding, native links and keyboard focus.
- Keep the integrated SVG silhouette and original navigation geometry used by checkout/footer regression tests.
- Support reduced-motion preferences.

**Trade-off:** Integrated rise is distinctive but requires viewport/safe-area verification at 320/390/430px and in fullscreen/keyboard scenarios. Mobile navigation remains hidden on desktop.

### ADR-03 — Category and desktop discovery

- Add desktop shortcuts to all categories, products, best sellers, reading material and order tracking. Use existing routes only.
- Group public canonical category links under their root categories, while still showing valid orphaned or cyclic legacy taxonomy safely as independent entries.
- Keep category list SSR and do not replace canonical product/category routes with filter queries.
- Never fake stock levels, price discounts, ratings or shipping guarantees.

## Verification requirements

- `pnpm install --frozen-lockfile`; typecheck, lint and unit tests for Admin/Storefront; Next and Vite production builds.
- E2E mobile routes in approved RTL order, selected-state semantics, search expansion and cart badge continuity.
- Verify `document.fonts.check('16px IRANSansXV')` and loaded CSS font family with the devtools Network font waterfall at cold/hot cache. Confirm there are no Vazirmatn requests.
- Screenshot comparison at 320/390/430px mobile and 768/1024/1440px desktop; check no horizontal overflow, 44×44px controls, safe area clearance, fixed navigation vs checkout CTA and category grouping.
- Lighthouse/Playwright CLS and INP smoke runs and font late-load/regression tests.
- Production data/providers remain read-only; payment/OTP and shipping-provider simulation only in isolated test environments.

## Implementation validation, 2026-10-11

The authorized Windows machine reconnected. Validation was performed from an isolated worktree without modifying the concurrent blog source changes.

- **PASS:** Storefront 122 unit tests, Admin 19 unit tests; TypeScript typechecks and ESLint for both applications.
- **PASS:** Admin Vite production build and Storefront Next.js 16 production build using the officially supported `--webpack` compiler.
- **PASS:** Browser smoke on 320, 390, 430, 768, and 1440px for Home/Categories; extra mobile checks for Search, Cart and Checkout. All routes returned HTTP 200 with no captured page errors or horizontal overflow.
- **PASS:** Browser requested only `IRANSansXV.woff2`, computed font was IRANSansXV, and Home/Category CLS was 0 in these local checks.
- **PASS:** Mobile five-link ordering, selected-state affordances, 57px+ hit surfaces, 11 displayed directory groups, 44px+ Footer clearance, and desktop navigation.
- **Note:** Browser Checkout accumulated about 0.094 CLS while loading cart/checkout content. This needs separate state-layout optimization; no evidence linked this shift to Vazirmatn.
- **Environmental limitation:** Frozen-lockfile install correctly passed the lockfile/supply-chain verification but could not complete downloads because npm Registry downloads repeatedly timed out. For local verification, read-only links into an existing same-version installation were used. This linked structure is rejected by Turbopack's filesystem-root protection, so the **default Turbopack production build remains unverified**. Webpack production build succeeded; a clean dependency installation and default build on a CI/clean workspace are still required before release.
- **Not performed:** Full purchase/payment E2E against provider sandbox and Production deployment. Providers and production data remain unchanged.

The PR remains isolated until the default production build can be verified cleanly and GitHub CI completes.
