# Canonical PLP specification

**Recovered Requirement:** R01 §10, WEB-02/03: real result count, clear sorting, structured facets, removable active chips, full-screen mobile filters, understandable grids. **Current Recommendation:** layout and apply/cancel mechanics below. Current [SEO architecture](../architecture/storefront-seo-architecture.md), [API mapping](api-ui-mapping.md) and authoritative CategoryPage prevail.

## Hierarchy

Shell → breadcrumb → Category H1 → optional approved category introduction → result count and sort/filter controls → applied-filter chips with clear-all → Product grid → pagination → optional governed supporting content → footer. Category editorial copy is not currently a CategoryPage field: omit until supported, never copy SEO description into visible prose without approval.

At wide, place FilterGroups in a 15rem inline-start sidebar and the result toolbar/grid in remaining space. Below wide, replace sidebar with a labelled filter button showing applied filter count and a full-screen FilterDrawer. Sort remains visible outside the drawer. Grid columns follow [tokens](canonical-design-tokens.md); reduce columns for text/reflow rather than shrinking typography. Count is API total across the selected result set, not items.length or a fabricated estimate. Announce successful changed count once, politely; do not announce every card.

## Filter and sorting readiness

| Filter/sort | Recovered direction | Current enablement rule |
| --- | --- | --- |
| Availability | Filter available inventory; source proposes testing only-in-stock default | Default remains all published/discoverable Products. Only server-supported availability filter may narrow results; no experiment/default or stock-last reorder is authorized |
| Discount | Filter genuine discount | Requires approved discount semantics and backend filtering/counts; comparison Money alone is not a promotional eligibility contract |
| Brand | Structured Brand choices | Brand association exists; public filter handling/UI not implemented; do not infer availability from Admin Brand list |
| Goal/use-case | Understandable customer need | Requires approved structured dimension, labels and mappings; no title parsing or diagnostic category fabrication |
| Active ingredient | Governed ingredient term | Requires structured Catalog data and scientific/content ownership |
| Dosage/form | Product form dimension | Requires actual structured values, not regex extraction from titles |
| Age/audience | Supplied audience facet | Requires governed term data; never imply suitability from age alone |
| Sorting | Clear stable ordering | Render only server-supported sorts; retain current server order until allowlisted query support exists. No client-side price/relevance/sales sorting of one page |

Current public routing accepts page and selectedSkuId for their respective uses; Category browsing does not implement the full future PublicCatalogFilter. A facets-shaped field is not proof that filter/sort requests operate. Show only functional controls after API/query contracts and scoped authorization exist. A 06E presentation-only release may deliver current categories/cards/count/pagination and omit unsupported controls; record that as partial delivery of the full discovery target.

## Filter interaction and URL state — Recommendation

URL state is the applied state, parsed/validated by the approved API/route contract. Controls start from it on SSR and hydration. Never invent parameter names here; use the eventual allowlist, bounds, normalization and serialization agreed with API/SEO. Preserve legitimate other query context, reset page to first when applied predicates or sorting change, and preserve predicates/sort when paginating. Unknown/invalid parameters retain the backend's deliberate error response.

Desktop groups and mobile drawer edit a local draft; explicit Apply commits one query navigation. Closing/Escape/Cancel discards unapplied changes; reopening reflects URL state. Clear-all in the drawer resets the draft, not the applied URL until Apply. Applied chips outside the drawer remove their predicate immediately via query navigation; external clear-all removes applied filters while preserving valid sort. Browser Back/Forward restores URL, controls, chips, count, page and grid together. Cancel stale requests; never let an older response overwrite newer state.

Drawer header has heading and close; body scrolls; footer keeps Apply/clear controls visible without hiding focus. While applying show a named busy region; errors retain draft and explain retry. No promise of live draft result count unless API supports it; applied count remains labelled as such. After success close drawer, restore filter-trigger focus and announce count; on pagination navigation move context to the results heading as appropriate, while Back preserves history/scroll behavior. See [mobile focus contract](mobile-experience-spec.md).

## Empty, failure and unavailable

A successful empty unfiltered category explains that no published Products are present. A successful filtered no-results state retains chips/controls, offers remove filters/clear-all and keeps the real zero count. Do not clear a user's query automatically. Backend outage produces the existing no-store 503, never an empty 200 or stale list. Missing/inactive category and out-of-range pages retain 404 policy. Rate-limit recovery respects Retry-After. Published unavailable/unknown-stock Products remain linked and readable unless an explicit supported applied predicate excludes them.

## Pagination and SEO

Use real previous/next links from API pageInfo and approved path/query serialization. Recommended page numbers only when the API provides reliable bounds; aria-current marks the current page. No client-only infinite scrolling. Every valid page has distinct server HTML and its own canonical, not a blanket first-page canonical.

Critical H1, Product links/name/price/availability/count, breadcrumb and pagination render on the server from one current aggregate. Arbitrary facets/sort default to noindex and exclusion from sitemap; deterministic self URL for normalized non-equivalent subsets, with curated indexable landings only through existing SEO approval. Do not add robots blocking as a substitute for noindex or canonicalize every subset to its parent. No legacy URL migration rule changes.

## Acceptance

06E checks real total vs page size, page boundaries, zero/unknown stock, missing price/media, long Persian names, no-result vs outage, keyboard drawer, apply/cancel/back-forward (when filters enabled), SSR anchors/canonical/status and no per-card hydration requests. Presentation changes cannot rewrite validated Catalog/Pricing/Inventory logic.
