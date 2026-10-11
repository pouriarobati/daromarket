# Daromarket Production Homepage Migration — 2026-10-11

## Source and boundaries

Observed public homepage: `https://daromarket.com/` (16 Elementor top-level sections). Source inventories: `homepage-2026-10-11.json` (ordered HTML capture) and `home-catalog-2026-10-11.json` (public WooCommerce Store API products, brand/category IDs and exact home image links). The Store taxonomy APIs require `hide_empty=false` to include empty brands and categories. The homepage's L-Carnitine card had a `#` target; replacing it with the matching public taxonomy URL is an **inferred UX correction**, not identical source behavior.

All migration scripts refuse writes outside localhost development database `/daromarket`. No WordPress credentials or production API write access are used.

## Local results — verified

- 8 banners stored as ready Media Assets (4 hero slides, 2 linked product promotions, 2 unlinked social tiles); 64 landscape derivative images. Six product promotion links resolve to active local canonical routes. Two named Banner Lists.
- 4 Active Product Collections: **11/11** `تخفیفات طلایی`, **12/12** `محصولات جدید`, **5/5** `پرفروش ترین محصولات`, **12/12** `محصولات سیمرغ داروی عطار`; retained manual source ordering. New-products product list includes 11 genuinely missing local products and one older existing product crosswalked by matching canonical URL/title, preventing duplication.
- Source unit `IRT` (Toman) converted through the project's pricing API. Prices of zero were not treated as valid offers. New product on-hand quantities initialized to 0 (public Store API provides no authoritative quantity); no inferred stock.
- All 10 selected brands matched to local Brand entities and **10 ready homepage brand images**; `الارو` and `فاربن` were imported from public source after querying `hide_empty=false`.
- **17 source category nodes** across goal-based and sports navigation, preserving parent hierarchy and canonical WordPress paths; one existing `مکمل بدنسازی` was reused, and its former local slug redirects to the source route. **12 ready category images**. Both 6-item goal navigation rows and the 6-item sports row are active and navigable. The L-Carnitine target is inferred from the matching source category because the legacy homepage points to `#`.
- Public product-category membership audit scanned 1,765 Store API products: 380 matched local products gained 485 source-supported membership relations. Two source products with relevant categories lacked an unambiguous local crosswalk and were skipped. `مکمل های سالمندان` currently has no direct assigned products, consistent with its empty public taxonomy listing.
- Home Page Template: **12 enabled sections**, preserved source section order. Local publication dry-run succeeded and rolled back, followed by successful **local revision 2 publication**, new draft revision 3. The published homepage workflow reads back all 12 sections; detail preview verified 10 brand images, two 6-image goal rows, 6 sports-category images, and 12 new product cards.

## Outstanding differences and launch safeguards

- `خواندنی‌ها` is based on existing admin-published articles (8 currently resolved in local preview), not the exact 12 homepage articles shown in the legacy source. Blog-content migration is a separate workstream and requires reconciliation before strict one-to-one content parity can be claimed.
- Home hero uses accessible CSS scroll snapping and preserves observed image ratios/links, but no controlled browser visual comparison yet verifies legacy auto-play or navigation-dots behavior on all devices.
- Original legacy footer/trust-service symbols are shell concerns and were not transplanted into the Home Template.
- Stock confirmation, Price audit and provider integrations still require launch readiness checks; local publication does **not** authorize production deployment.

## Reproducible operations

1. `python scripts/migration/capture-production-home.py .local/daromarket-production-home.html`
2. `python scripts/migration/capture-home-catalog.py`
3. `node scripts/migration/import-home-products.mjs` (dry-run), then `--apply-local`
4. `node scripts/migration/import-home-taxonomy.mjs` (dry-run), then `--apply-local`
5. `python scripts/migration/capture-home-category-membership.py`
6. `node scripts/migration/link-home-category-products.mjs` (dry-run), then `--apply-local`
7. `node scripts/migration/seed-production-home.mjs` (dry-run), then `--apply` (guarded local only)
8. Preview, publisher preflight, test suite, and explicit admin-controlled publication. Never automatically publish to production.

Importer reruns are designed to avoid duplicates, preserve unrelated site content, and reject unsafe ambiguity. Only public crawled information or local database evidence may authorize item matching; no assumptions are written as product/brand/category facts.
