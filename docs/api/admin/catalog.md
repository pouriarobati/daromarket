# Admin catalog and media operations

All paths below append to `/api/v1/admin`. Every row requires the staff realm and listed permission(s), resource/field checks and [transport conventions](../conventions.md). Write = CSRF/Origin plus Audit on the same mutation transaction. `I` = Idempotency-Key; `M` = If-Match owning root. `-` = read/no idempotency mutation. Success: create201, query/edit/action200, explicitly queued202. Schemas in [catalog](../schemas.md); common errors inherited from [errors](../errors.md). A comma in Permission means both are required. Unknown policy prevents dependent command with PolicyUnresolved.

| Operation ID | Method / path | Permission | Request -> response | Validation / domain errors | Retry |
| --- | --- | --- | --- | --- | --- |
| admin.product.list | GET /products | catalog.product.read | AdminCatalogFilter -> CursorPage<ProductAdmin> | allowlisted search/filter/sort | - |
| admin.product.get | GET /products/{id} | catalog.product.read | ID -> ProductAdmin | current authorized draft view | - |
| admin.product.create | POST /products | catalog.product.create | ProductCreate -> ProductAdmin | references/title/typed attributes; Conflict | I |
| admin.product.update | PATCH /products/{id} | catalog.product.update | ProductPatch -> ProductAdmin | published readiness recheck, active refs; PublishNotReady/Conflict | IM |
| admin.product.axes | PUT /products/{id}/variant-axes | catalog.sku.manage | VariantAxesChange -> ProductAdmin | full combinations and parent guard; Conflict | IM |
| admin.product.eligibility | POST /products/{id}/sale-eligibility | catalog.product.publish | SaleEligibilityChange -> ProductAdmin | current version/reason; archived cannot approve; restrictive revocation allowed; InvalidStateTransition | IM |
| admin.product.readiness | GET /products/{id}/publish-readiness | catalog.product.read | ID -> Readiness | product-publish-v1: required title/slug/category/priced enabled SKU/primary image; no positive-stock/Brand/SEO-override requirement | - |
| admin.product.publish | POST /products/{id}/publish | catalog.product.publish | PublishRequest -> ProductAdmin | reevaluate under locks; PublishNotReady/PreconditionFailed | IM |
| admin.product.unpublish | POST /products/{id}/unpublish | catalog.product.unpublish | Reason -> ProductAdmin | allowed lifecycle; InvalidStateTransition | IM |
| admin.product.archive | POST /products/{id}/archive | catalog.product.archive | Reason -> ProductAdmin | preserve references/orders; InvalidStateTransition | IM |
| admin.sku.list | GET /products/{id}/skus | catalog.product.read | CursorQuery -> CursorPage<SkuAdmin> | parent scope | - |
| admin.sku.get | GET /skus/{id} | catalog.product.read | ID -> SkuAdmin | parent/resource scope | - |
| admin.sku.create | POST /products/{id}/skus | catalog.sku.manage | SkuCreate -> SkuAdmin | If-Match Product; complete axes/global code; Conflict | IM |
| admin.sku.update | PATCH /skus/{id} | catalog.sku.manage | SkuPatch -> SkuAdmin | If-Match SKU; lock parent, signature/code validation; Conflict | IM |
| admin.sku.enable | POST /skus/{id}/enable | catalog.sku.manage | Reason -> SkuAdmin | global stable code/complete options/non-archived parent; Conflict | IM |
| admin.sku.disable | POST /skus/{id}/disable | catalog.sku.manage | Reason -> SkuAdmin | parent public readiness; PublishNotReady | IM |
| admin.sku.archive | POST /skus/{id}/archive | catalog.sku.manage | Reason -> SkuAdmin | no history deletion; PublishNotReady/InvalidStateTransition | IM |
| admin.category.list | GET /categories | catalog.category.read | CursorQuery plus parentId? -> CursorPage<CategoryAdmin> | stable position/id; parent tree scope | - |
| admin.category.get | GET /categories/{id} | catalog.category.read | ID -> CategoryAdmin | current structure version | - |
| admin.category.create | POST /categories | catalog.category.manage | CategoryCreate -> CategoryAdmin | structure version/active parent; Conflict | I |
| admin.category.update | PATCH /categories/{id} | catalog.category.manage | CategoryPatch -> CategoryAdmin | ready media, bounded projection fanout; Conflict/MediaNotReady | IM |
| admin.category.move | POST /categories/{id}/move | catalog.category.manage | CategoryMove -> CategoryAdmin | cycle/sibling/structure versions; Conflict | IM |
| admin.category.reorder | POST /categories/reorder | catalog.category.manage | CategoryReorder -> Command | body structure version supplies precondition; complete sibling set | I |
| admin.category.activate | POST /categories/{id}/activate | catalog.category.manage | Reason -> CategoryAdmin | active ancestry/unique new route; Conflict | IM |
| admin.category.impact | GET /categories/{id}/impact | catalog.category.read | ID -> Impact | authorized reference counts | - |
| admin.category.archive | POST /categories/{id}/archive | catalog.category.manage | Reason -> CategoryAdmin | active children/published memberships reject; Conflict | IM |
| admin.brand.list | GET /brands | catalog.brand.read | CursorQuery plus q? -> CursorPage<BrandAdmin> | nameAsc/id, q<=200 | - |
| admin.brand.get | GET /brands/{id} | catalog.brand.read | ID -> BrandAdmin | reference scope | - |
| admin.brand.create | POST /brands | catalog.brand.manage | BrandCreate -> BrandAdmin | ready logo, no name identity inference | I |
| admin.brand.update | PATCH /brands/{id} | catalog.brand.manage | BrandPatch -> BrandAdmin | media/fanout; Conflict/MediaNotReady | IM |
| admin.brand.impact | GET /brands/{id}/impact | catalog.brand.read | ID -> Impact | published references | - |
| admin.brand.archive | POST /brands/{id}/archive | catalog.brand.manage | Reason -> BrandAdmin | published references reject; Conflict | IM |
| admin.attribute.list | GET /attributes | catalog.attribute.read | CursorQuery plus scope?/kind? -> CursorPage<AttributeAdmin> | codeAsc/id | - |
| admin.attribute.create | POST /attributes | catalog.attribute.manage | AttributeCreate -> AttributeAdmin | unique code, valid type/unit; Conflict | I |
| admin.attribute.update | PATCH /attributes/{id} | catalog.attribute.manage | AttributePatch -> AttributeAdmin | no used-type conversion; Conflict | IM |
| admin.attribute.retire | POST /attributes/{id}/retire | catalog.attribute.manage | Reason -> AttributeAdmin | active references reject; Conflict | IM |
| admin.attribute.values | GET /attributes/{id}/values | catalog.attribute.read | CursorQuery -> CursorPage<AttributeValueAdmin> | definition scope, position/id | - |
| admin.attribute.value.create | POST /attributes/{id}/values | catalog.attribute.manage | AttributeValueCreate -> AttributeValueAdmin | If-Match definition; select only, unique code | IM |
| admin.attribute.value.update | PATCH /attribute-values/{id} | catalog.attribute.manage | AttributeValuePatch -> AttributeValueAdmin | own version/reference guard; Conflict | IM |
| admin.attribute.value.retire | POST /attribute-values/{id}/retire | catalog.attribute.manage | Reason -> AttributeValueAdmin | active references reject; Conflict | IM |
| admin.attribute.group.list | GET /attribute-groups | catalog.attribute.read | CursorQuery -> CursorPage<AttributeGroupAdmin> | position/id | - |
| admin.attribute.group.create | POST /attribute-groups | catalog.attribute.manage | AttributeGroupWrite -> AttributeGroupAdmin | unique code; Conflict | I |
| admin.attribute.group.update | PUT /attribute-groups/{id} | catalog.attribute.manage | AttributeGroupWrite -> AttributeGroupAdmin | used code immutable; Conflict | IM |
| admin.attribute.group.retire | POST /attribute-groups/{id}/retire | catalog.attribute.manage | Reason -> AttributeGroupAdmin | active definition references reject; Conflict | IM |
| admin.media.authorize | POST /media/upload-intents | media.upload | UploadAuthorize -> UploadAuthorization | file type/size/quarantine policy; PolicyUnresolved | I |
| admin.media.finalize | POST /media/{id}/finalize | media.upload | UploadFinalize -> Pending (202) | owned intent, source pinned/server checked; Conflict | I |
| admin.media.get | GET /media/{id} | media.read | ID -> MediaAdmin | private source excluded | - |
| admin.media.impact | GET /media/{id}/impact | media.read | ID -> Impact | live/historical retention holds | - |
| admin.media.retire | POST /media/{id}/retire | media.manage | Reason -> Pending (202) | reference lock/claim; Conflict | IM |
| admin.product.media.list | GET /products/{id}/media | catalog.product.read, media.read | CursorQuery -> CursorPage<MediaUsage> | product ownership, ordered usage | - |
| admin.product.media.attach | POST /products/{id}/media | catalog.product.update, media.manage | MediaAttach -> MediaUsage | If-Match Product; ready asset; MediaNotReady | IM |
| admin.product.media.update | PATCH /products/{id}/media/{usageId} | catalog.product.update, media.manage | MediaUsagePatch -> MediaUsage | If-Match Product; usage belongs to product | IM |
| admin.product.media.reorder | PUT /products/{id}/media-order | catalog.product.update, media.manage | MediaReorder -> Command | If-Match Product; exact usage set; Conflict | IM |
| admin.product.media.primary | POST /products/{id}/media/{usageId}/primary | catalog.product.update, media.manage | empty object -> Command | If-Match Product; one primary; MediaNotReady | IM |
| admin.product.media.detach | DELETE /products/{id}/media/{usageId} | catalog.product.update, media.manage | Reason -> Command | If-Match Product; readiness; PublishNotReady | IM |
| admin.sku.media.list | GET /skus/{id}/media | catalog.product.read, media.read | CursorQuery -> CursorPage<MediaUsage> | SKU parent scope, ordered usage | - |
| admin.sku.media.attach | POST /skus/{id}/media | catalog.sku.manage, media.manage | MediaAttach -> MediaUsage | If-Match SKU; ready and parent guard | IM |
| admin.sku.media.update | PATCH /skus/{id}/media/{usageId} | catalog.sku.manage, media.manage | MediaUsagePatch -> MediaUsage | If-Match SKU; own usage; Conflict | IM |
| admin.sku.media.reorder | PUT /skus/{id}/media-order | catalog.sku.manage, media.manage | MediaReorder -> Command | If-Match SKU; exact set | IM |
| admin.sku.media.primary | POST /skus/{id}/media/{usageId}/primary | catalog.sku.manage, media.manage | empty object -> Command | If-Match SKU; ready; MediaNotReady | IM |
| admin.sku.media.detach | DELETE /skus/{id}/media/{usageId} | catalog.sku.manage, media.manage | Reason -> Command | If-Match SKU; parent readiness; PublishNotReady | IM |

Media usage changes bump the owning Product/SKU version; response additionally emits `X-Owner-Version` where the body is a usage record. Set/reorder/detach Command.resourceId/version identify the owning root. DELETE above detaches a usage; it never physically deletes an asset. Full media retirement remains separate and asynchronous. Product/SKU create does not silently create a price, inventory account, SEO route or placeholder media.
