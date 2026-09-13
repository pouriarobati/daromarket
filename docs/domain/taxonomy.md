# Category and Brand contracts

Decision D03-03; trace CAT-TAX-001, CAT-BRAND-001 and the [requirements register](../requirements/traceability.md). DC35-04 now requires at least one active valid Category for Product publication; multiple memberships and explicit primary breadcrumb remain. Brand is optional because no existing requirement proves universal Brand requiredness.

## Category aggregate

Category owns its ID, name, parent ID, sibling position, draft/active/archived status, description and optional ready Media reference. SEO owns its route and metadata. Product owns membership rows and one optional primary breadcrumb category. Category does not own products or delete them. A taxonomy structure revision is a concurrency guard, not a second business tree.

CreateCategory, UpdateCategory, MoveCategory, ReorderCategories and ArchiveCategory are commands; GetCategory, GetTree, GetAncestors and GetCategoryImpact are queries. A move supplies expected category and structure versions, new parent and complete ordered sibling IDs for affected parents. Acquire the structure guard before reading ancestry; reject self-parent, descendant-parent, duplicate/missing siblings, foreign-tree IDs and archived parent. Increment structure version and changed nodes in one transaction. Relative positions are contiguous nonnegative integers maintained by this command; the uniqueness check must be deferred until the reorder completes. Ordinary edits cannot set parent/position.

Draft categories are editable; activation requires valid route and active ancestry. Archiving requires an explicit impact preview and no active descendants or published-product memberships. Caller must first move/retire affected content; no implicit cascade or mass unpublish. Moving an active subtree preserves stable route identities; a hierarchy-derived URL change, if later approved by Q-SEO-02, is a separate SEO workflow with redirects and cannot occur through a title patch. No restore transition until the owner defines it.

The transaction covers nodes, structure revision, Audit, synchronous Search updates for every affected published product and `taxonomy.category.changed.v1`. Large changes exceeding the [search transaction limit](../contracts/search.md) are rejected with an impact report; they require reviewed maintenance/rebuild workflow, never partial success. No async event is required to establish current category truth. Consumers of the event are inactive rebuild catch-up/approved cache or notification integrations only.

## Brand aggregate

Brand owns name, description, optional ready logo, active/archived state and revision; SEO owns route. CreateBrand, UpdateBrand and ArchiveBrand expose separate capabilities from Catalog. GetBrand/ListBrands/GetBrandImpact return bounded views. Duplicate display names are allowed; normalized route claims are unique. Never infer brand identity from title text.

ArchiveBrand requires a reason and reference impact. **Decision:** reject while a published product references the brand; require an explicit Catalog reassignment/removal and readiness check first. Archived brands remain visible in authorized historical reads; old order snapshots do not change. Hard delete and cascade-to-product are forbidden. Create/edit/archive update Audit, relevant Search documents and `taxonomy.brand.changed.v1` atomically. Media readiness is queried through its port; Media never writes Brand. Reference changes lock Brand/Media guards so archival cannot race assignment.

Public queries filter active categories/brands and published products. Admin APIs live in [catalog operations](../api/admin/catalog.md); physical relationships and locks are in [data](../data/relational-model.md) and [concurrency](../data/concurrency.md).
