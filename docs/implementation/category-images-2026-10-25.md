# Category and subcategory images — 2026-10-25

## Behavior

The Admin root-category and subcategory create forms and their shared editor accept an optional PNG, JPEG or WebP image up to 10 MiB. The editor previews the current/new image, preserves the existing image when no replacement is chosen, and removes only the category association when the explicit removal checkbox is saved. Selecting a file alone does not mutate the category.

Creation now accepts and forwards optional mediaAssetId in both route-aware create contracts. Existing taxonomy ready-media validation, retention holds, audit, version checks, staff permissions and storefront media projections remain authoritative. No schema migration, category hierarchy change or production data change is needed. Upload controls require media.read, media.upload and media.manage, matching the existing Admin upload flow.

## Files

- apps/admin/src/catalog/CategoryImageField.tsx: shared image form, validation, preview and upload resolution.
- apps/admin/src/CommerceApp.tsx: root/subcategory creation and shared editor integration.
- apps/api/src/http/commerce.ts: pass creation image reference to taxonomy owner.
- packages/api-contracts/openapi.json and generated contract outputs: optional create image reference.
- scripts/foundation/e2e.mjs: real root/subcategory create, preserve, replace, reload and remove coverage using isolated test data.

## Validation

Full build, lint, type checks and the expanded local commerce E2E passed (pinned Chromium 156.0.8078.4). The E2E exercises create/preserve/replace/remove for both root categories and subcategories against the test services; no real provider calls or production writes. Localhost publication and browser evidence are recorded separately. Production deployment is not included.
