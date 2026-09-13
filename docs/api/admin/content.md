# Content and SEO operations

Prefix `/api/v1/admin`; staff realm/capabilities/resource scope; CSRF/Origin and Audit on writes. I=Idempotency-Key, M=If-Match. [Schemas](../schemas.md), [errors](../errors.md), [conventions](../conventions.md) apply; create201/read/action200. Owner-specific read capability/resource scope is additionally required when changing an owner's SEO route/metadata. DC35-10 defines ordinary permission-based publication without universal maker/checker. Exceptional production content policy and legacy migration remain Q-CON-01/Q-SEO-01/02; expanded content features remain Q-CON-02.

| Operation ID | Method / path | Permission | Request -> response | Validation / domain errors | Retry |
| --- | --- | --- | --- | --- | --- |
| admin.content.list | GET /content | content.read | CursorQuery plus kind?/status? -> CursorPage<ContentAdmin> | updatedAtDesc/id | - |
| admin.content.get | GET /content/{id} | content.read | ID -> ContentAdmin | private draft safe view | - |
| admin.content.create | POST /content | content.edit | ContentCreate -> ContentAdmin | bounded safe document/locale; PolicyUnresolved | I |
| admin.content.revision | POST /content/{id}/revisions | content.edit | ContentSave -> ContentAdmin | immutable revision, media/link schema; Conflict | IM |
| admin.content.history | GET /content/{id}/revisions | content.read | CursorQuery -> CursorPage<ContentRevisionView> | immutable history, revisionNumberDesc/id, bounded | - |
| admin.content.review | POST /content/{id}/reviews | content.review | ContentReview -> Command | own revision/content.review; optional attributed review; Conflict | IM |
| admin.content.publish | POST /content/{id}/publish | content.publish | ContentPublishRequest -> ContentAdmin | content.publish/current valid revision/route/media; no mandatory second reviewer; PublishNotReady | IM |
| admin.content.unpublish | POST /content/{id}/unpublish | content.publish | Reason -> ContentAdmin | current lifecycle; InvalidStateTransition | IM |
| admin.content.archive | POST /content/{id}/archive | content.publish | Reason -> ContentAdmin | history/reference hold; InvalidStateTransition | IM |
| admin.seo.reserve | POST /routes | seo.manage | RouteReserve -> RouteAdmin | plus catalog.product.read/category.read/brand.read/content.read for target; SlugInUse Conflict | I |
| admin.seo.get | GET /routes/{id} | seo.read | ID -> RouteAdmin | namespace/owner scope | - |
| admin.seo.impact | GET /routes/{id}/impact | seo.read | ID -> Impact | aliases/legacy mapping/readiness | - |
| admin.seo.metadata.get | GET /routes/{id}/metadata | seo.read | ID -> MetadataAdmin | metadataVersion for concurrency, source owner state | - |
| admin.seo.metadata.update | PUT /routes/{id}/metadata | seo.manage | MetadataWrite -> MetadataAdmin | If-Match metadata; target read/resource scope; invalid canonical/publication Conflict | IM |
| admin.seo.slug | POST /routes/{id}/slug-changes | seo.manage | SlugChange -> RouteAdmin | If-Match route and body ownerVersion; target/alias/collision guard; Conflict | IM |
| admin.seo.redirect.create | POST /redirects | seo.manage | RedirectCreate -> RouteAdmin | approved namespace, target read/resource scope, one-hop/cycle guard; Conflict | I |
| admin.seo.redirect.retire | POST /redirects/{id}/retire | seo.manage | Reason -> RouteAdmin | If-Match route; SEO approval/reference impact, no automatic path reuse; Conflict/PolicyUnresolved | IM |

Route reservation atomically creates initial self-canonical metadata with no unapproved indexability override; it returns metadata version via detail. Public indexability still depends on owner publication and policy. Redirect retirement preserves the path claim/history. Structured data is an API-generated view from current commerce facts, not an Admin JSON editing endpoint. Slug/canonical revisions never rewrite legacy URLs without an approved mapping.
