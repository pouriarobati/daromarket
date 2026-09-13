# Catalog: Product, SKU and publication

Trace: CAT-PROD-001, CAT-VAR-001, CAT-STATE-001, ADMIN-PROD/DATA/VAR-001; ADR 0002/0007/0011. Observed E058 has 30/60 options and an unknown parent SKU; E055 is public but unpriced. Neither observation approves identifier or publication rules. Decisions D03-02/04, now specialized by approved [DC35-01/02/03/04/10](../requirements/phase-03-5-decision-closure.md). The dated observations remain evidence, not the source of the new approval.

## Responsibility, data and aggregates

Catalog owns Product title/descriptions/publication status/sale eligibility/revision, SKU identity/status/option assignments, ProductCategory membership, descriptive attribute assignments and product/variant media usage. SEO owns slug/path/metadata; Pricing owns amounts; Inventory owns quantities. Public Catalog views resolve those relationships without taking their ownership.

| Aggregate root | Members / value objects | Transactional invariants and concurrency |
| --- | --- | --- |
| Product | Text/revision, ProductCategory, product attribute assignments, ProductMedia, allowed variant dimensions | One structural version; valid references, one primary breadcrumb if categories exist, unique selected dimensions and ordered gallery. Optimistic Product If-Match plus structural row lock for assignment changes |
| SKU | VariantOption/VariantAttributeValue, SKU identifiers, optional measurements, VariantMedia links | Exactly one immutable parent Product; one selected value per variant axis, no duplicate complete option combination within Product. Own optimistic revision; creation/option edits also lock parent Product and update its structural revision |

A Product may have zero SKUs while draft. A simple sellable item still uses a distinct SKU with an empty option signature; it does not bypass the SKU model. Canonical signature is a sorted, unambiguous sequence of attribute-ID/value-ID pairs, not labels or an unchecked hash. Unique `(product_id, option_signature)` reserves even archived combinations; reactivation uses the original identity after reviewed validation. Changing the dimensional vocabulary of an existing product requires an explicit structural operation validating all affected SKUs, never a generic field patch. Product price/stock direct mutation is forbidden.

## Product-level versus SKU-level facts

| Fact | Owner / variability |
| --- | --- |
| Title, narrative descriptions, warnings, Brand, Category memberships | Product; a SKU may have a derived display label, not independent contradictory instructions |
| Slug/public URL/SEO | Product route owned by SEO; variants selected by stable option identity and legacy query mapping, not an automatic URL per SKU |
| Code/barcodes | SKU code is required, globally unique across all statuses and immutable once assigned; trim/NFC, preserve case/leading zeros, case-sensitive comparison. Optional barcode is descriptive, not an identity/uniqueness claim; legacy scanning/import rules are later scope |
| Selling/comparison price | May differ by SKU, exclusively Pricing |
| Availability and stock | May differ by SKU/approved stock grain, exclusively Inventory; SKU status is an additional Catalog eligibility gate |
| Images | Ordered ProductMedia gallery; VariantMedia may select its own ordered ready assets, falling back to Product gallery under approved publication policy |
| Weight/dimensions | Optional SKU measured shipping weight in grams and length/width/height in millimetres, exact positive decimals; null means not supplied, never zero or assumed equal across variants. Requiredness depends on delivery policy |
| Attributes | Informational assignments at Product or SKU as explicitly defined; variant-defining single-select values at SKU |
| Status | Product publication and SKU enabled/disabled/archived are separate; an enabled SKU is not automatically purchasable |

## ProductStatus and transition contract

Decision: use `draft`, `published`, `unpublished`, `archived`, justified by ADMIN-PROD-001. `unpublished` records a previously published/explicitly withdrawn product; it is not stock unavailability. SKUStatus: `enabled`, `disabled`, `archived`; all retain identity/history. A new SKU is disabled until required identity/option validation passes; enabling uses an explicit command. Archived records cannot be patched/purchased. Restoration is a later policy, not a hidden transition.

| Source → target | Actor / command | Preconditions | Atomic effects / event |
| --- | --- | --- | --- |
| absent → draft | Staff CreateProduct | Create permission, valid bounded title/input | Product version 1, Audit; no public Search document |
| draft or unpublished → published | Staff PublishProduct | Publish permission, current expected revision, deterministic readiness passes with approved policy version | Product/status history + usable SEO claim + synchronous Search projection + Audit + `catalog.product.published.v1` |
| published → unpublished | Staff UnpublishProduct | Unpublish permission, revision, reason | Hide public resolution, tombstone active Search, preserve route/history/orders; Audit + `catalog.product.unpublished.v1` |
| draft or unpublished or published → archived | Staff ArchiveProduct | Archive permission, revision/reason, policy/reference impact accepted | Product and SKU purchase eligibility disabled through parent gate; route retained nonpublic, Search tombstone, Audit + `catalog.product.archived.v1`; no inventory/price/history deletion |
| draft/unpublished/published → same state | Staff UpdateProduct / structural commands | Update permission, revision, valid fields/references; if published rerun affected readiness rules | New revision; synchronous Search update when public; Audit + `catalog.product.updated.v1` for public changes only |

All unlisted transitions fail `InvalidStateTransition`; a same-key replay returns its original outcome. SKU enable/disable/archive uses separate permissions and versioned commands; option edits of a referenced SKU cannot reinterpret historical orders. Existing OrderItem option snapshots stay immutable.

## Sale eligibility and Catalog existence

SaleEligibilityStatus is `pending_review`, `approved`, `restricted` or `rejected`, independently persisted on Product. New Product is pending_review. Catalog existence/publication never proves legal sale permission. Only approved eligibility can participate in a purchase; restricted has no automatic exception bypass. Informational publication of other statuses is allowed if ordinary publication requirements pass, but public views disable purchasing and explain eligibility without exposing private review notes. Production legal classification remains Q-COM-01/D.

SetSaleEligibility requires catalog.product.publish, Product If-Match, reason and policyReference; no catalog.product.update or role name can approve sale. Any current eligibility may move to another through that explicit attributed command, except archived Products cannot be newly approved. Restrictive revocation is always permitted and cannot be blocked by unrelated price/media readiness. It updates Product revision plus immutable product_sale_eligibility_history, Audit and public catalog.product.updated.v1/Search facts atomically. Title/body/composition/variant-axis/value changes reset approved eligibility to pending_review in the same command/history; unrelated alt/order-only edits preserve it. Concurrent order/eligibility checks lock the Product, so later Checkout cannot consume obsolete approval.

V1 has no universal maker/checker: the same actor may edit and approve/publish with both permissions. This status records an attributable commerce decision, not a legal certificate or generalized regulatory workflow. Future class-specific requirements are added only by explicit approved policy.

## Deterministic publish readiness

`GetProductPublishReadiness(productId, expectedVersion?)` returns `{productId, version, policyVersion, evaluatedAt, ready, blockingIssues[], warnings[]}` with initial policyVersion `product-publish-v1`. Every issue has a stable lower-dot code, JSON Pointer path, owner and safe message. Readiness is advisory; Publish reruns it under current locks/versions and returns PublishNotReady or PreconditionFailed on conflict. Frontend only renders issues; it does not duplicate the predicate.

| Check | Initial V1 predicate / issue |
| --- | --- |
| Product | not archived; valid nonblank bounded title and safe domain content; product.archived or product.title_missing |
| Slug | valid unique stable canonical Product route with no redirect/collision; route.missing or route.conflict |
| Categories | at least one active valid assigned Category, with valid primary breadcrumb membership; category.required or category.reference_invalid. One category may become primary deterministically; multiple require explicit primary |
| SKU | at least one enabled non-archived SKU with valid global code and complete distinct option signature; sku.active_required or sku.identity_invalid |
| Price | at least one of those SAME enabled SKUs has a current valid positive canonical IRR price under consumer-price-v1; price.required. A price on a disabled/unrelated SKU does not satisfy this |
| Media | ready primary Product media, pinned complete manifest; media.primary_required or media.not_ready. Variant-only primary does not substitute |
| Stock | no positive quantity or reservation required; zero stock and missing balance never block publish. Public availability is unavailable for zero, unknown for absent balance; neither authorizes sale |
| Brand | optional; if supplied must be valid. No requirement proves every product must have a Brand |
| SEO text | explicit title/description or deterministic safe fallback from product title/plain short description; missing optional override does not block |
| Eligibility / tax | valid explicit eligibility status; not-approved produces a non-purchase warning, not an invented legal approval. Tax not calculated does not block publication; it leaves final consumer payable unresolved |
| Authorization | Publish command separately requires catalog.product.publish and staff realm; readiness GET is not authorization |

Price validity is evaluated at the command's database time. Later stock depletion or price-period expiry does not automatically unpublish/delete a route; current reads show unavailable/unpriced facts safely and Checkout revalidates. Public Product updates recheck affected invariants, with the explicit exception allowing restrictive eligibility revocation. No mandatory two-person approval is added.

## Commands, queries, events and dependencies

Commands: Create/UpdateProduct, ReplaceCategories, AssignAttributes, ConfigureVariantDimensions, Create/Update/Enable/Disable/ArchiveSKU, ReorderMedia, SetPrimaryMedia, SetSaleEligibility, Publish/Unpublish/ArchiveProduct. Queries: GetProduct, ListAdminProducts, ResolveSKU, GetPublishReadiness, ExportCatalogReadFacts. Consumed integration events: none required for ordinary authoritative mutations; Media readiness is checked via its interface, not asynchronously assumed. Emitted useful public-change events above feed rebuild catch-up/approved integrations; normal active Search updates are synchronous. [Admin contracts](../api/admin/catalog.md) and [Storefront views](../api/storefront/catalog.md) expose capabilities without repositories. Publication workflow supplies Pricing/Inventory readiness facts through owner interfaces; Product domain never imports their adapters.

SKU public option/label/status/attribute/media changes lock the Product structural root and bump its public revision as well as the affected SKU revision. The coordinator revalidates any published Product, refreshes its active Search document and emits one catalog.product.updated.v1 for that Product revision when public facts changed. Price/stock revisions remain independent owner facts hydrated at read time. Disabled or archived parent/SKU combinations are never purchasable even if a stale SKU URL is supplied.
