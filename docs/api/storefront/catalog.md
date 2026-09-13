# Public Storefront read contracts

Prefix `/api/v1/storefront`; public read only, no customer or staff data. [Conventions](../conventions.md), [schemas](../schemas.md), [errors](../errors.md) apply. All successful reads200; missing/non-public404; invalid filters400; rate429; dependency/projection outage503. No write/idempotency headers needed. Returned HTML inputs, metadata and JSON-LD share the same bounded primary snapshot and evaluatedAt.

| Operation ID | Method / path | Auth | Request -> response | Validation / domain errors | Retry |
| --- | --- | --- | --- | --- | --- |
| storefront.home | GET /home | public | optional approved locale -> HomeView | approved section composition only; PolicyUnresolved for unapproved merchandising configuration | - |
| storefront.products | GET /products | public | PublicCatalogFilter excluding q/relevance -> PublicPage<ProductCard> plus facets and SeoView | published authoritative eligibility/filter/count/sort before pagination | - |
| storefront.product | GET /products/{id} | public | ID plus selectedSkuId? -> ProductPage | selected SKU belongs/is public; non-public404; unknown SKU400 | - |
| storefront.route | GET /route | public | `{path:RelativePath,locale?:ApprovedLocale}` -> `{kind:product or category or brand or content or redirect,resourceId:ID or null,redirectPath:RelativePath or null,statusCode:200 or 301 or 308,seo:SeoView}` | host from trusted ingress, normalized claim; no external redirect;404/503 | - |
| storefront.category | GET /categories/{id}/page | public | PublicCatalogFilter -> PublicPage<ProductCard> plus `{category:{id,name},breadcrumb,facets,seo}` | only active hierarchy/current products; exact total | - |
| storefront.brand | GET /brands/{id}/page | public | PublicCatalogFilter -> PublicPage<ProductCard> plus `{brand:{id,name},facets,seo}` | active brand/current products | - |
| storefront.navigation | GET /navigation | public | locale? -> `{categories:{id,name,path,parentId}[],brands:{id,name,path}[],links:{label,path}[],evaluatedAt}` | bounded approved menu composition max200 nodes; no all-catalog waterfall | - |
| storefront.search.products | GET /search/products | public | PublicCatalogFilter with q -> SearchPage plus SeoView | normalizer fa-search-v1, product-only; empty/no-results explicit | - |
| storefront.search.content | GET /search/content | public | q/page/pageSize -> PublicPage<{id,title,path,excerpt,media}> plus queryState | content-only, same normalization, no private revisions | - |
| storefront.content | GET /content/{id} | public | ID -> `{id,title,document:ContentDocument,media:MediaView[],seo:SeoView,relatedProducts:ProductCard[],evaluatedAt}` | published/reviewed version; links filtered by current target visibility | - |

Route resolution may precede one page-aggregate API request. Once identity is known, use one bounded page DTO rather than independent product, price, inventory, media, breadcrumb and metadata requests. Next server never reads PostgreSQL directly. API controls query limits/snapshot and supplies current Money/Offer; clients do not synthesize missing prices or fake product arrays. Home/related links use approved composition policy; unavailable configuration returns an explicit error/empty approved section, not invented merchandising.

Category/brand/filter query state is preserved in canonical UI navigation; indexability, pagination/variant canonical and legacy redirects follow SEO policy. Mutable responses are not shared across requests by an application cache. Image derivatives alone use immutable CDN caching. Sitemaps/robots feeds derive current route/owner eligibility through a bounded internal read/export capability; exact endpoint/routing/legacy inclusion remains Q-SEO-01/02, never automatically include every claim.
