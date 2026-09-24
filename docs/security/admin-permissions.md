# Admin authorization domain and capability catalog

Trace ADMIN-SEC-001, ADMIN-AUDIT-001, NFR-SEC-001/002/003/004. **Confirmed DC35-09/10 plus the approved DaroTime extension:** the 42 executable backend capability codes remain authoritative; the seven operational role templates below are configurable initial templates. No role is seeded/assigned here. A staff principal needs active AdminUser membership, current role grants, required proof strength and resource/field policy. Customer principals cannot satisfy a staff capability even if a string matches.

AdminRole is an aggregate root with name/code/state/version and RolePermission members. AdminUser owns UserRole assignments, status and version, while Identity owns credentials. Permission catalog is maintained with backend code, read-only through API; arbitrary role strings or new permission rows do not create executable powers. Commands CreateRole, UpdateRoleGrants, AssignUserRoles, ProvisionStaff and DisableStaff are audited; queries ListPermissions/ListRoles/GetStaffAccess/GetAccessImpact are privileged. Role/user changes lock an authorization revision guard and relevant roots; protected commands check current grants under the guard so revocation cannot race a later privileged commit. Missing grant denies by default. No role imports commerce repositories.

## Capability catalog

| Permission code | Server-authorized scope |
| --- | --- |
| catalog.product.read | product/SKU draft and published Admin views |
| catalog.product.create | create draft product |
| catalog.product.update | edit content/relationships, no publish/price/stock powers |
| catalog.product.publish | publish after product-publish-v1 readiness; separately authorize attributed sale-eligibility decisions |
| catalog.product.unpublish | unpublish with reason |
| catalog.product.archive | archive with impact check |
| catalog.sku.manage | create/edit/enable/disable/archive SKU; no price/stock |
| catalog.category.read | taxonomy tree and impact |
| catalog.category.manage | category create/edit/move/reorder/activate/archive |
| catalog.brand.read | brand and reference impact |
| catalog.brand.manage | brand create/edit/archive |
| catalog.attribute.read | definitions/values/groups |
| catalog.attribute.manage | vocabulary/presentation management under reference guards |
| media.read | safe Admin manifest/status/usage |
| media.upload | authorize/finalize validated upload |
| media.manage | contextual usage and guarded retirement; owning resource capability also required |
| pricing.read | current prices and immutable history |
| pricing.change | reasoned versioned price revision under Finance policy |
| promotion.read | read DaroTime promotion campaigns, lifecycle and resolved targeting facts; no price mutation authority |
| promotion.manage | create/update/activate/archive DaroTime promotions under the Promotion domain rules; no base-price mutation authority |
| inventory.read | account balances and movement history |
| inventory.adjust | approved exact adjustment/reconciliation cause |
| order.read | operational order view excluding unrelated customer/auth secrets |
| order.transition | allowed operations only, not arbitrary status patch |
| payment.read | sanitized attempt/evidence/reconciliation summary |
| payment.reconcile | request trusted verification and record approved evidence-based resolution |
| customer.read | support profile and redacted contact lookup |
| customer.pii.read | additional approved contact/address fields for justified support task; also customer.read |
| content.read | content/revision/review views |
| content.edit | draft and revision edits |
| content.review | record an optional attributed review; no universal two-person requirement |
| content.publish | publish/unpublish/archive only when governance satisfied |
| seo.read | routes, metadata, history and impact |
| seo.manage | guarded SEO-only slug/canonical/redirect changes plus target read/resource scope; no product-content/price/stock authority |
| staff.read | staff membership/status/access |
| staff.manage | provision/disable staff under approved grantable scope |
| role.read | roles and maintained permission catalog |
| role.manage | configurable role grant changes within approved grantable subset |
| staff.roles.assign | assign existing approved role bundles within delegated scope |
| audit.read | redacted audit query; no edit/export implied |
| operations.jobs.read | redacted outbox/media/reconciliation job health |
| operations.jobs.manage | attributed replay/resolve; no payload edits or receipt deletion |

No `*`, implicit superadmin bypass, arbitrary customer impersonation, audit deletion, refund, real capture, unrestricted export or bulk privilege is granted. Refund/import/export/reviews/merchandising permissions are added only with approved feature scope and contracts. Break-glass access, if required later, uses separately approved short-lived access, strong proof, dual attribution and audit; it is not an ordinary role bundle or environment-variable bypass.

## Initial configurable operational templates

DC35-09/10 approves providing these templates, not assigning permissions to any named person. Codes are explicit; role names never participate in authorization. Catalog Manager defaults to Editor only; adding catalog.product.publish makes Editor + Publisher, without granting price/stock rights. Content publish/review may likewise be configured separately.

| Bundle | Initial capability codes / explicit optional extension |
| --- | --- |
| Catalog Manager | catalog.product.read, catalog.product.create, catalog.product.update, catalog.sku.manage, catalog.category.read, catalog.category.manage, catalog.brand.read, catalog.brand.manage, catalog.attribute.read, catalog.attribute.manage, media.read, media.upload, media.manage; optional publisher extension catalog.product.publish, unpublish/archive separately assigned |
| Pricing Manager | catalog.product.read, pricing.read, pricing.change, promotion.read, promotion.manage |
| Inventory Manager | catalog.product.read, inventory.read, inventory.adjust |
| Order Operator | order.read, order.transition, inventory.read, payment.read; only enabled approved Order transitions |
| Content / SEO Manager | content.read, content.edit, seo.read, seo.manage, catalog.product.read, catalog.category.read, catalog.brand.read, media.read, media.upload, media.manage; content.publish/content.review optional; no automatic product.publish/price/stock permissions |
| Customer Support | customer.read, order.read, payment.read; customer.pii.read separately justified/assigned |
| Administrator | staff.read, staff.manage, role.read, role.manage, staff.roles.assign, audit.read, operations.jobs.read; no automatic commerce/PII/financial powers |

No Super Administrator role is needed for this foundation: existing architecture discusses break-glass as an optional operational mechanism, not a required universal role. Deployment-owner provisioning/recovery is an attributed controlled runbook, not an HTTP permission bypass or an always-on superuser.

Grantable capability scope is explicit data: admin_grant_scope lists which maintained permission codes a staff administrator may delegate to other principals. Controlled initial provisioning receives an explicit scope list; the default is empty, not wildcard. The selected per-person scope/role assignments are deployment data, not an unknown schema/authorization rule. Staff/role assignment commands require their own capability AND the delegated subset; never self-elevate through a role currently held. Protect the final access administrator and require recent MFA for access changes. Bootstrap can provision distinct initial operators with explicit role selections; no actual account or grant is created in this task.

Editing and publishing are independent capabilities. A publisher can be the editor when both are assigned; no universal maker/checker, regulatory workflow engine or extra permission code is introduced. Production staff onboarding/recovery review and named operational content owners remain launch tasks, not reasons to block the first controlled login/product slice. Role mutations audit capability changes and impacted staff IDs, never credentials. [Admin API](../api/admin/access.md), [sessions](sessions.md), [data model](../data/relational-model.md).
