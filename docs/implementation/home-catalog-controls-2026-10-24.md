# Homepage controls, catalog editing and checkout recovery — 2026-10-24

Owner-requested changes on `fix/home-catalog-controls-20261024`, rebased onto `2291079` on 2026-10-25 after concurrent banner/media/search/hero releases; the CSS conflict retains both hero controls and catalog styles.

## Behavior

- Homepage section headings lose the decorative green marker; collection links share the heading alignment. Mobile brand/sports rails expose roughly 3.5 items, with compact circular source artwork. Admin Home Template supports `default`, `circle_rail` and `goal_grid` on category/brand sections; goal grids use two mobile columns.
- Collection backgrounds and lead images now come only from collection data. Removed the golden-title special case and hardcoded golden image. Local public-production artwork/settings are reconciled through owner commands; source evidence and explicit inferred taxonomy mappings are in `references/current-site/home-controls-2026-10-24.json`.
- Eight local taxonomy moves preserve category IDs, product memberships and canonical routes. Category create/move rejects a third level and rejects making a category with children into a subcategory. Four formerly nested sports categories are flattened to bodybuilding. Four local semantic subcategories receive parent roots; the latter mappings include documented adaptations/inferences.
- Inventory adjustment accepts a new absolute total on-hand count. It computes the delta against the same version submitted in If-Match, retaining the audited inventory API and reservation constraints. Concurrent changes still require reloading; stock cannot be silently overwritten.
- A product PATCH containing only `active:false` permits missing weights. Other product PATCH edits retain the existing weight guard. Integration coverage verifies deactivate succeeds and activate/title edit fail until weight is set. Bulk edits apply the same weight guard except deactivation. Dedicated SKU weight editing remains available.
- Optional expiry-date text fact is seeded, never automatically assigned. It is a display fact, not a batch-expiry inventory system. Facts and tags sit side by side on desktop and stack on mobile.
- Order-free expired/cart-stale checkout attempts are abandoned even after shipping selection. Fresh attempts still conflict, now with an owner-scoped continuation ID and Persian recovery link. Cart and order locks retain transaction serialization; immutable quotes/order history remain untouched.

## Checkout diagnosis

The supplied replay returned 412: expected cart version 23, actual 24. A separate stale open ready-quote attempt for that cart was confirmed without an order; the old guard only abandoned `delivery_unresolved` attempts. This is a reproducible 409 `CheckoutAlreadyOpen` trap, not proof that the historical response was 412. No user tokens/contact details are retained here. No real order/payment was executed.

## Data execution and recovery

Additive migrations `0080_home_navigation_display.js` and `0081_optional_expiry_fact.js` applied to development and test. Earlier numbering 0078/0079 was changed before execution to preserve concurrent main migrations.

`node scripts/migration/reconcile-home-catalog.mjs` previews; `--apply-local` imports validated public assets, stores a local before-image, then atomically moves categories, refreshes affected projections in 100-product batches, saves collection visuals and publishes the home revision. It fails closed outside local development. The existing five product sections are retained; each receives at most nine homepage preview items to respect the existing 48-card composition budget. Collection result sets, sort and progressive loading are unchanged. Duplicate sections already present in the home template are not deleted.

`extend-local-home-art.mjs [asset UUIDs] --apply` creates content-addressed source-aspect profiles for ready assigned category/collection artwork. Old media remains intact. The frontend selects those profiles for source artwork. Sports originals are only 120px; they are not presented as newly recovered high-resolution originals.

Rollback content through Admin revision history and saved local before-images, using owner category/collection commands with current versions. Do not delete imported assets that remain referenced or alter immutable commerce history. Migration down does not delete a selected expiry definition.

## Verification

- Frozen pinned toolchain: Node 24.21.0 / pnpm 12.3.4.
- Integration suite passed 39 tests, including shipping-selected stale attempt replacement, category depth rejection, display-style preview/publication persistence, and weightless deactivation with guarded edits.
- The full check reached and passed contracts, lint, types, unit tests, integration, migration validation, builds and commerce Chromium E2E. Its Admin browser fixture still assumed delta input; after updating the fixture, all 28 Admin browser tests passed. Remaining gates passed separately: UI/UX 8 groups, accessibility 14 viewports, format and dependency audit (no known vulnerabilities). Final integration rerun after the bulk-weight guard: 39/39. Post-rebase Storefront tests: 168/168. Post-publication browser verification remains a release step recorded in the local receipt.
- Applied local reconciliation: eight moves, four collection visuals, six sports assets. No production data/provider changes.
- Automated checks do not establish physical-device/assistive-technology approval or close the production launch gates.
