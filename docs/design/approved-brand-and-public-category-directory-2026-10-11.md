# Approved Daromarket identity and public category directory

Date: 2026-10-11

## Current state and decisions

### Approved brand identity

**Confirmed:** the source artwork received from the user is the precise green/white health-cross/leaf/red-accent logo and a Persian wordmark, archived unaltered in `docs/brand/approved-logo-source.png`.

**Previous decision:** the manually authored minimalist-D vector. **Reason for change:** the supplied approved artwork differs materially; using the old vector loses visual fidelity. **New decision:** derive WebP horizontal, symbol and full-square versions by cropping/scaling source imagery, never generatively recreating its shapes or lettering. **Trade-off:** light-surface raster variants; maintain master in source control for future reproduction.

Active paths: `approved-horizontal.webp` (Header/Footer), `approved-mark.webp` (mobile nav), `approved-square.webp` (Open Graph) and `icon.png` / `apple-icon.png` (Next static metadata icons). Old SVG references remain retained only for history; `app/icon.svg` removed.

### Contact information

**Observed:** Production Contact page main telephone block uses `43344359-051` and `09337735451` for tracking; its Footer uses inconsistent `051433344359` digits.

**Decision:** canonical `+985143344359` / `۰۵۱-۴۳۳۴۴۳۵۹`; tracking `+989337735451` / `۰۹۳۳۷۷۳۵۴۵۱`. All Storefront UI consumers use `STORE_PROFILE`. No new telephone number was invented.

### Complete public category source

**Previous workaround:** homepage Category Row + Search Facet; only currently merchandised or searchable categories appeared.

**New endpoint:** `GET /api/v1/storefront/catalog/categories`; anonymous read; bounded 500 active categories from Taxonomy domain, filtered to active canonical Category Routes, ordered by stored position then id; `HomeCategoryView` records including `id, name, parentId, path, media`. Returned `CategoryDirectoryView` includes `evaluatedAt`. No publication/edit capability or private data exposed.

**Consumer:** `/categories` loads it on SSR and client mode, displays parent/child ordering, handles malformed cycles, and has a bounded temporary fallback to the old API during rolling deployment. Search results and Homepage content are never treated as authoritative for active taxonomy.

**Trade-off:** all active categories with canonical routes may include empty categories. Counts are intentionally not invented or computed with expensive joins; product counts remain absent until an explicit requirement and performant projection are established. The 500 item defensive cap is visible and must be increased with pagination if taxonomy expands beyond this range.

## Verification and release

- Contract generated from OpenAPI with typed client and server; backend read is subject to existing validation and routing pipeline.
- Source derived assets include native browser-sized icon and Apple icon.
- Unit tests cover brand usage, type contracts, full parent/child directory and empty-Result fallback.
- Browser smoke covers 390px and 1440px for Home/Category/Checkout, one main landmark, H1, new logo, phone links and absence of horizontal overflow.
- Isolated local test environment only for full Checkout/Payment E2E. **Never connect testing to live Zibal/Tipax/Tapin or send production OTP**.
- On final release ensure API is deployed with Storefront, then review category routing/SEO behavior and invalidate prior cached category pages as needed.

No production deployment is part of this branch; merge only after tests, lint, builds and E2E results have been reviewed.

## Verification evidence — completed

- 2026-10-11: typed contract generation, API client, API TypeScript and Storefront TypeScript checks PASS
- Storefront unit tests: 122 passed; API unit tests: 121 passed; Admin unit tests: 19 passed
- API, Storefront and Admin production builds and lint PASS; Admin entry bundle below budget
- Isolated Chromium purchase E2E: PASS, including Login → Cart → Checkout → Shipping → Order recovery, Admin, Catalog, SSR PLP/PDP, responsive and accessibility flow; no production provider/payment calls
- Integration: 32 tests passed after correcting an existing Navigation contract serialization defect (the public Navigation response had included internal `mediaAssetId` fields, forbidden by the public schema)
- Isolated browser smoke at 390/1440 CSS px: approved mark/wordmark loaded in Header, Footer and mobile nav, correct pharmacy/tracking links, no horizontal overflow, single page main/H1; 109 routed active categories and subcategories displayed in the test database
- Local E2E ports temporarily changed for collision avoidance, restored to Repository defaults before commit
- Does not represent a Production deployment. Live payment, SMS and shipping-provider release checks remain distinct operational gates
