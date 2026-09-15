# Design ↔ API mapping

## Phase 06A.2 canonical handoff

[Canonical page/component specs](canonical-design-principles.md) now define target behavior, replacing prior target-Unknown notes where scoped. The current-operation table below remains authoritative and unchanged: 67 executable operations; Home/Search/full facets/related/governed content remain absent or incomplete. A canonical UX requirement is not evidence that an API exists. [Shell](storefront-shell-spec.md), [PLP](plp-spec.md), [PDP](pdp-spec.md) and [Homepage](homepage-spec.md) define omission/staged-delivery behavior for these gaps.

## Original Phase 06A evidence

Authority for **implemented operations** is [canonical OpenAPI](../../packages/api-contracts/openapi.json), checked against [HTTP dispatch](../../apps/api/src/http/commerce.ts) and actual callers. The older [Storefront contract](../api/storefront/catalog.md) and [Admin contract](../api/admin/catalog.md) include future operations; their presence in Markdown does not mean they are implemented. No API changes are authorized here, and no screenshot-specific endpoints are proposed.

| Planned surface | Existing query / implementation | Missing API or interaction support | Overfetching risk | Underfetching risk | Server/client and SSR boundary |
| --- | --- | --- | --- | --- | --- |
| Homepage | `storefront.navigation`; root SSR category links | `storefront.home` absent; approved merchandising/composition also absent | Reusing full PDP DTO for tiles; avoided by future requirements review | No hero/campaign/content/curated section contract | Server public configuration → API; client only for justified interaction |
| PLP | `storefront.route` then `storefront.category`; CategoryPage cards/pageInfo/seo | General `storefront.products`, full filter/sort UI and category editorial body absent | Existing bounded aggregate avoids per-card browser/API fanout; preserve it | No approved facet behavior/editorial fields; root route accepts page only for listing needs | SSR one current aggregate, real page links; UI does not calculate totals |
| PDP | `storefront.route` then `storefront.product`; ProductPage | Configured variants/attributes and purchase flow absent; target gallery/recommendations Unknown | Avoid loading full PDPs for cards or duplicating metadata queries | No authorized reviews/recommendations/advanced variant data | Request-local memoized aggregate for body/metadata/JSON-LD; selectedSkuId supported in route but no final selector UI |
| Search | Search projection exists internally; public Search endpoint absent | `storefront.search.products`, suggestions and content Search absent; approved relevance/suggestion scope needed | Client must not download catalog for search or filter current page | Missing SearchPage/query state and public search interaction | Future SSR results + limited client entry/suggestions; authoritative server hydration before filters/count/page |
| Admin Product List | `admin.product.list`, Brand/Category discovery; current title query and next cursor | No new API demonstrated necessary by absent design | Bounded owner per-row hydration; retain documented performance debt, not a redesign | Current reference selects load first 100 rows; search helps but exhaustive browsing is not guaranteed | Browser typed client through first-party Admin proxy; staff/session/no-store |
| Admin Product Editor | Product/SKU/readiness/category/route/metadata reads; owner forms | Advanced axes/options and broader editing not implemented; older contract entries are future scope | Current refresh rereads several owner resources; evaluate after actual layout rather than invent new endpoint | Product/SKU/media bounded to 100; larger aggregates fail; no silent child omission | Browser draft state plus versioned owner mutations; refresh authoritative state after save |
| Admin Media | Intent → authenticated binary source PUT → finalize → status → attach/primary/order/alt/detach | General media-library browse not present; no target proves it needed | Polling/status refresh can repeat work; bound lifecycle and stop on completion | Pending/failed/upload error need fuller UX; do not equate 202 with ready | Browser receives safe transport URL, never S3 secret; worker produces sanitized derivatives |
| Admin Pricing | Policy/current price/create/change/history, forms + history | Future scheduling `PolicyUnresolved`; advanced Promotion out of scope | Load histories on demand, preserve signed cursor | Final payable/tax remain null/unresolved; no display synthesis | Separate price timeline version and reason; exact string input, API computes |
| Admin Inventory | Locations/account read/create/adjust/history, forms + history | Reservation/fulfillment/multiple active locations not enabled | Do not load every movement eagerly | Unknown absent account differs from zero; no future warehouse controls assumed | Explicit account version/delta/reason; server atomic adjustment and immutable history |

## Current operation reference

Paths and methods below are checked against OpenAPI by the Phase 06A validator. Public operations have no staff/customer authentication; Admin operations inherit staff realm/current capabilities and mutation Origin/CSRF/idempotency/If-Match rules as declared. All are no-store commerce/private reads/writes. [Owner mapping](domain-ui-mapping.md) and [permissions](../security/admin-permissions.md) govern which forms may call them.

| Operation ID | Method | Path |
| --- | --- | --- |
| `admin.identity.csrf` | GET | `/api/v1/admin/identity/csrf` |
| `admin.identity.challenge` | POST | `/api/v1/admin/identity/challenges` |
| `admin.identity.verify` | POST | `/api/v1/admin/identity/challenge-verifications` |
| `admin.identity.session` | GET | `/api/v1/admin/identity/session` |
| `admin.identity.logout` | POST | `/api/v1/admin/identity/logout` |
| `admin.brand.list` | GET | `/api/v1/admin/brands` |
| `admin.brand.create` | POST | `/api/v1/admin/brands` |
| `admin.brand.get` | GET | `/api/v1/admin/brands/{id}` |
| `admin.brand.update` | PATCH | `/api/v1/admin/brands/{id}` |
| `admin.category.list` | GET | `/api/v1/admin/categories` |
| `admin.category.create` | POST | `/api/v1/admin/categories` |
| `admin.category.get` | GET | `/api/v1/admin/categories/{id}` |
| `admin.category.update` | PATCH | `/api/v1/admin/categories/{id}` |
| `admin.product.list` | GET | `/api/v1/admin/products` |
| `admin.product.create` | POST | `/api/v1/admin/products` |
| `admin.product.get` | GET | `/api/v1/admin/products/{id}` |
| `admin.product.update` | PATCH | `/api/v1/admin/products/{id}` |
| `admin.category.move` | POST | `/api/v1/admin/categories/{id}/move` |
| `admin.category.activate` | POST | `/api/v1/admin/categories/{id}/activate` |
| `admin.product.publish` | POST | `/api/v1/admin/products/{id}/publish` |
| `admin.product.unpublish` | POST | `/api/v1/admin/products/{id}/unpublish` |
| `admin.product.archive` | POST | `/api/v1/admin/products/{id}/archive` |
| `admin.product.eligibility` | POST | `/api/v1/admin/products/{id}/sale-eligibility` |
| `admin.product.readiness` | GET | `/api/v1/admin/products/{id}/publish-readiness` |
| `admin.sku.create` | POST | `/api/v1/admin/products/{id}/skus` |
| `admin.sku.list` | GET | `/api/v1/admin/products/{id}/skus` |
| `admin.sku.get` | GET | `/api/v1/admin/skus/{id}` |
| `admin.sku.enable` | POST | `/api/v1/admin/skus/{id}/enable` |
| `admin.sku.disable` | POST | `/api/v1/admin/skus/{id}/disable` |
| `admin.sku.archive` | POST | `/api/v1/admin/skus/{id}/archive` |
| `admin.media.authorize` | POST | `/api/v1/admin/media/upload-intents` |
| `admin.media.finalize` | POST | `/api/v1/admin/media/{id}/finalize` |
| `admin.media.get` | GET | `/api/v1/admin/media/{id}` |
| `admin.media.retire` | POST | `/api/v1/admin/media/{id}/retire` |
| `admin.media.retry` | POST | `/api/v1/admin/media/{id}/retry` |
| `admin.product.media.list` | GET | `/api/v1/admin/products/{id}/media` |
| `admin.product.media.attach` | POST | `/api/v1/admin/products/{id}/media` |
| `admin.product.media.update` | PATCH | `/api/v1/admin/products/{id}/media/{usageId}` |
| `admin.product.media.detach` | DELETE | `/api/v1/admin/products/{id}/media/{usageId}` |
| `admin.product.media.primary` | POST | `/api/v1/admin/products/{id}/media/{usageId}/primary` |
| `admin.product.media.reorder` | PUT | `/api/v1/admin/products/{id}/media-order` |
| `admin.pricing.policy` | GET | `/api/v1/admin/pricing-policy` |
| `admin.price.current` | GET | `/api/v1/admin/skus/{id}/price` |
| `admin.price.create` | POST | `/api/v1/admin/skus/{id}/price-timelines` |
| `admin.price.change` | PUT | `/api/v1/admin/price-timelines/{id}` |
| `admin.price.history` | GET | `/api/v1/admin/price-timelines/{id}/revisions` |
| `admin.inventory.locations` | GET | `/api/v1/admin/stock-locations` |
| `admin.inventory.create` | POST | `/api/v1/admin/inventory-accounts` |
| `admin.inventory.read` | GET | `/api/v1/admin/skus/{id}/inventory` |
| `admin.inventory.adjust` | POST | `/api/v1/admin/inventory-accounts/{id}/adjustments` |
| `admin.inventory.movements` | GET | `/api/v1/admin/inventory-accounts/{id}/movements` |
| `admin.seo.reserve` | POST | `/api/v1/admin/routes` |
| `admin.seo.owner` | GET | `/api/v1/admin/routes` |
| `admin.seo.get` | GET | `/api/v1/admin/routes/{id}` |
| `admin.seo.metadata.get` | GET | `/api/v1/admin/routes/{id}/metadata` |
| `admin.seo.metadata.update` | PUT | `/api/v1/admin/routes/{id}/metadata` |
| `admin.seo.slug` | POST | `/api/v1/admin/routes/{id}/slug-changes` |
| `storefront.route` | GET | `/api/v1/storefront/route` |
| `storefront.navigation` | GET | `/api/v1/storefront/navigation` |
| `storefront.product` | GET | `/api/v1/storefront/products/{id}` |
| `storefront.category` | GET | `/api/v1/storefront/categories/{id}/page` |
| `admin.seo.namespaces` | GET | `/api/v1/admin/route-namespaces` |
| `admin.job.list` | GET | `/api/v1/admin/job-deliveries` |
| `admin.job.action` | POST | `/api/v1/admin/job-deliveries/{id}/actions` |
| `admin.audit.search` | GET | `/api/v1/admin/audit-log` |
| `admin.audit.get` | GET | `/api/v1/admin/audit-log/{id}` |
| `admin.media.source` | PUT | `/api/v1/admin/media/{id}/source` |

## Error and implementation boundary

Preserve typed Problem Details codes, request IDs and safe messages. Current ActionForm maps common errors and emits status, disables its fieldset while busy and refreshes owner state after success; it does not provide a complete field-level/concurrency-reconciliation design. Readiness warnings must remain distinct from blockers. A successful publish cannot be simulated by optimistic UI; durable follow-up remains transactional Outbox/worker work.

Material gaps above are **Confirmed absent implementation or Unknown target need**, not permission to expand API scope. New requirements must first map to domain/query needs and existing policies. Final-design review may reveal additional gaps after actual sources arrive.
