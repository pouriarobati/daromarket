# Phase 16 Validation — Admin Productization & Merchandising

Date: 2026-09-24
Status: PASS for the implemented owner-independent refinement slice

## Validated scope

- Physically right-fixed RTL Admin Sidebar.
- Homepage Management, Product Collections, Banner Management, Banner Lists and Landing Management are independent Admin destinations where requested.
- Product onboarding has optional description/Subcategory and required initial Toman price.
- Product onboarding creates Product + SKU + Price Timeline through application boundaries.
- Category and Subcategory have separate creation routes and mandatory slugs.
- Category creation is root-only; Subcategory requires an active root Category.
- Category/Subcategory slugs reserve real public /product-category/<slug>/ routes.
- Brand slug continues to create/use the public Brand route.
- Product Collection Create/Edit includes Product Search, CSV, Brand, Category, Subcategory, existing Collection, Search Query, Sort and Discount Range.
- Existing Collection sources are cycle-guarded; Search Query sources use the public search projection.
- Empty Product Collection sources resolve to all published Products.
- Banner Create/Edit supports Link/Dynamic targeting.
- Dynamic Banner entity types: Product Collection, Brand, Category, Subcategory and Product.
- Dynamic Banner activation verifies public lifecycle/route readiness.
- Banner ratio is persisted and rendered as actual Storefront aspect ratio.
- Banner List has independent CRUD/lifecycle and ordered Banner membership.
- Homepage banner_list references Banner List.
- Published Homepage Template is the only source of Homepage content and order; no automatic Category/Brand fallback remains.
- Dynamic Product Collection target has a real /collection/[id] Storefront route.
- Home Template API route is registered: unauthenticated GET returns 401 instead of 404.
- Admin routes for Product Create, Category Create, Subcategory Create, Home Template, Collection Create, Banner Create and Banner Lists return 200 through the Admin shell.

## Gates

- Contract regeneration: PASS.
- Migration 0009_admin_merchandising_refinement applied successfully to development and test databases.
- Development/test DB status: ready.
- Workspace lint/boundary checks: PASS.
- Workspace typecheck: PASS.
- API unit tests: 12/12 PASS.
- Real integration tests: 7/7 PASS.
- Storefront tests: 48/48 PASS.
- Storefront production build: PASS and includes /collection/[id].
- Admin production build: PASS.
- git diff --check: PASS.

## Runtime probes

- GET /api/v1/admin/merchandising/home-template without Admin session => 401, confirming route exists.
- Admin /merchandising/home-template => 200.
- Admin /merchandising/collections/new => 200.
- Admin /merchandising/banners/new => 200.
- Admin /merchandising/banner-lists => 200.
- Admin /catalog/categories/new => 200.
- Admin /catalog/subcategories/new => 200.
- Admin /catalog/products/new => 200.

## Remaining manual/visual validation

- Authenticated browser visual comparison against the supplied Snapp Market/Express reference screenshots.
- Populate real merchandising resources through Admin and review the resulting Homepage composition visually.
- External Banner URLs remain intentionally unsupported until an explicit external-link security/UX policy exists.
