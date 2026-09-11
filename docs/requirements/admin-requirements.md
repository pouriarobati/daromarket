# First-party Admin / Backoffice requirements

**Confirmed constraint:** Daromarket owns the Admin and commerce system of record; see [0001](../decisions/0001-first-party-ownership.md). **Recommendation:** All detailed workflows and priorities below are derived future requirements, not observations of the existing private Admin. Staff must operate approved workflows without database access or developer intervention.

Evidence basis: [catalog](../discovery/catalog-current-state.md), [PDP](../discovery/product-detail-current-state.md), [content](../discovery/content-current-state.md), and [SEO findings](../seo/current-state.md). Final role definitions and launch scope require Q-ADM-01/02.

## Must Have

| ID | Operational requirement | Testable acceptance |
| --- | --- | --- |
| ADMIN-PROD-001 | Create/edit products and explicitly transition draft, published, unpublished, and archived states. | Draft is not publicly purchasable; authorized publish runs required-data validation; unpublish/archive preserves historical order references and records an audit event. |
| ADMIN-DATA-001 | Manage title, slug, descriptions, specifications, categories, brands, reusable attributes, and variant/SKU assignments. | Editing data previews the affected product; duplicate identifiers or invalid references are rejected; product and SKU identity remain distinct. |
| ADMIN-VAR-001 | Manage option combinations and SKU-specific availability/pricing. | Staff can operate the observed 30/60-count use case without duplicating the parent product; conflicting combinations are rejected. |
| ADMIN-MEDIA-001 | Upload, preview, reorder, choose primary media, edit alt text, associate media with variants, and archive/delete safely. | Unsupported content is rejected; referenced media cannot disappear from historical context without an explicit safe policy; primary image and ordering persist. |
| ADMIN-PRICE-001 | Manage selling price and optional comparison/original price with permission checks, explicit units, and price history. | Unauthorized change fails; authorized change records previous/new values and actor; nonsensical amounts and invalid discount relationships are rejected under approved rules. |
| ADMIN-INV-001 | Set operational availability and adjust inventory with reason and movement history. | An adjustment records SKU, quantity delta, reason, actor/time; concurrent updates do not silently overwrite movements. |
| ADMIN-CAT-001 | Manage category hierarchy, ordering, slugs/URLs, descriptive copy, and SEO fields. | Cycles and invalid parents are rejected; moving a category shows affected URLs for review; references remain consistent. |
| ADMIN-BRAND-001 | Create/edit/archive brands, logo, content, and SEO fields. | Archive handles assigned products explicitly and preserves history; brand archive behavior is previewable. |
| ADMIN-ATTR-001 | Define reusable attributes/values and assign them to products or variant dimensions. | Staff can distinguish informational usage/warning fields from count options; incompatible values and duplicate definitions are flagged. |
| ADMIN-ORDER-001 | List/search orders and view items, totals, delivery information, payment status, and history within permission limits. | Search by approved identifiers returns only authorized records; paid status cannot be fabricated by an ordinary catalog editor. |
| ADMIN-ORDER-002 | Apply only approved order transitions and record reason/history. | An invalid transition is rejected; cancellations coordinate with payment/inventory according to approved rules, not an arbitrary status dropdown. |
| ADMIN-CUST-001 | Look up customers, profiles, and order history with permitted operational actions. | Roles see only necessary fields; access and changes are auditable; no unapproved impersonation or credential visibility. |
| ADMIN-SEO-001 | Manage titles, descriptions, slugs, controlled canonicals, and redirects. | Invalid/cross-domain canonical overrides and redirect loops are rejected or restricted for explicit review; URL changes have impact previews and audit history. |
| ADMIN-SEC-001 | Separate Admin authentication, RBAC, and named permissions from customer accounts. | Customer sessions cannot invoke staff actions; revoked access ceases to authorize requests. Exact roles/MFA policy require approval. |
| ADMIN-AUDIT-001 | Search protected audit history for privileged actions. | Authorized reviewers can reconstruct who changed what and when; ordinary operators cannot erase their audit records. |
| ADMIN-CONT-001 | Maintain operational/legal/support pages and article/product references through first-party tools. | Required content can be reviewed/published without developer edits; FAQ placeholder text is prevented from silently becoming approved policy. |

## Should Have

| ID | Operational requirement | Testable acceptance |
| --- | --- | --- |
| ADMIN-BULK-001 | Controlled product/price/stock import/export with preview, validation, and per-row outcomes. | Invalid rows never silently corrupt accepted records; exports respect privacy and permissions. |
| ADMIN-PROMO-001 | Manage approved promotion schedules/eligibility and explain active price effects. | Preview shows eligible items and effective dates; mutually incompatible promotions are flagged according to confirmed business rules. |
| ADMIN-CONT-002 | Content revisions, review ownership, scheduled publishing, and review/comment moderation. | A reviewer can compare versions and approve or reject a change with history. |
| ADMIN-PAY-001 | Payment reconciliation and refund initiation under separate authorization. | Finance can reconcile provider evidence and identify discrepancies; refunds follow approved state/amount limits and audit rules. Provider integration is not selected here. |
| ADMIN-OPS-001 | Delivery status, carrier references, and exception queues. | Operators can find delayed/unfulfilled orders and record resolution without changing financial facts. |
| ADMIN-QUALITY-001 | Report missing prices/media/SKUs, invalid SEO fields, stale links, and orphaned taxonomy. | Each report links to the editable entity and distinguishes a permitted non-sale product from bad data. |

## Could Have

| ID | Operational requirement | Testable acceptance |
| --- | --- | --- |
| ADMIN-WORK-001 | Saved views and bulk editorial actions with permission-aware previews. | Operator can preview the affected set and inspect per-item results. |
| ADMIN-MERCH-001 | Curated related-product and landing-page merchandising controls. | Operators can preview campaign placement and remove expired selections without code changes. |

## Later

| ID | Candidate only | Gate |
| --- | --- | --- |
| ADMIN-MULTI-001 | Multi-location allocation, supplier purchasing, or batch/expiry operational screens. | Promote priority immediately if Q-INV-01 confirms these are launch-critical; not assumed unnecessary. |
| ADMIN-ANALYTICS-001 | Advanced cohort, campaign attribution, and predictive operational reports. | Approve goals/data/privacy before scope; basic operational metrics remain necessary. |

No existing Admin screens were inspected, no future Admin UI was designed, and no implementation/technology selection was made.
