# Component inventory — Phase 06A

## Implemented foundation inventory — Phase 06B

[Phase 06B implementation](../implementation/phase-06b-ui-foundation.md) now supplies Storefront-local CSS Container/Stack/Cluster/Grid/Section/Prose/Surface and semantic typography, plus Button, IconButton, Input, Select, Checkbox, Radio, Fieldset, Alert, LoadingIndicator, Skeleton, EmptyState and ErrorState. Native focus/disabled/busy/invalid/checked and relevant hover/active states are covered by [targeted validation](../testing/phase-06b-validation.md). All are server-compatible. SearchInput, Switch, overlays, shell, commerce and final page compositions remain deferred. This is implemented canonical groundwork with review-candidate screenshots, not historical pixel approval or Admin visual coverage. The inventories below retain their original phase scope.

## Current canonical registry — Phase 06A.2

The [canonical component specification](canonical-component-spec.md) now defines responsibility, semantics, states, RTL/responsive/a11y and authority for all requested foundations/navigation/controls/commerce/discovery/information/feedback components. Specifications are Current Recommendations grounded in R01, not evidence of implemented or screenshot-approved components. The 43-row table below remains the historical functional inventory; its target-Unknown statements are superseded for components covered by the canonical spec.

| Canonical family | Components / correspondence | Availability |
| --- | --- | --- |
| Foundations | Container, Stack, Cluster, Grid | New reusable presentation specifications, no runtime implementation |
| Navigation | Header, Main Navigation (historical Desktop Navigation), Mobile Navigation, Search Entry, Breadcrumb, Footer | Separate public/staff composition; Search dependencies explicit |
| Controls | Button, IconButton, Input (Text Input), SearchInput (Search Input), Select, Checkbox, Radio, Switch | Native semantics/states specified; historical Textarea retained for existing forms |
| Commerce | ProductCard, ProductImage, Price, OriginalPrice (historical DiscountPrice), DiscountBadge, Availability (StockState), ProductMeta, QuantitySelector | Names are conceptual mapping only, no file/component rename. QuantitySelector is future only |
| Discovery | SortControl, FilterGroup, FilterChip (removable Chip), FilterDrawer (scoped Drawer), Pagination | Unsupported query controls remain gated |
| Information | Badge, Tabs, Accordion, Alert, TrustBlock | Content/governance dependencies remain explicit |
| Feedback | Skeleton, EmptyState, ErrorState, Loading (includes decorative Spinner), Toast | Consistent semantic token/state contracts |

Historical additional candidates (Mega Menu, SKU/Variant Selector, Tooltip, Divider, Tag, Modal, Dropdown, Popover, PermissionDenied and NotFound) are retained, not removed or automatically scheduled. Each must use the shared contracts if an authorized composition needs it; complex variants/private screens keep their existing gates. ProductCard has its own [detailed specification](product-card-spec.md).

## Historical Phase 06A functional inventory

**Approved component evidence: Missing for every row.** Observed usage below refers exclusively to temporary Phase 05 screenshots or inspected code, never an approved component sheet. Candidate reusable status is **Inferred**; it does not authorize implementation or feature expansion. Sources: [manifest](design-manifest.md), [Storefront](../../apps/storefront/src/CommerceDocument.tsx), [Admin](../../apps/admin/src/CommerceApp.tsx), [API mapping](api-ui-mapping.md).

Every component lacks approved visual states. For interactive candidates, default/focus/disabled/loading/error and other applicable gaps are specified in the [state matrix](component-state-matrix.md); optional components are required only if an approved screen actually uses them. All final responsive behavior is Unknown except the explicitly non-authoritative functional observations below.

| Group | Component | Observed functional usage (not final) | Variants / visible functional states | Relevant data contract | Reuse classification (Inferred) | Accessibility requirement | Responsive evidence / target |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Navigation | Header | Functional Storefront brand link; Admin title/nav (L02–L04) | Public/staff are separate; default | NavigationView / SessionView | Reusable within each realm | Landmarks; label navigation | Unknown target; retain reachable links |
| Navigation | Desktop Navigation | Functional Admin Catalog/logout (L02) | Staff default | NavigationView / SessionView | Realm-specific reusable | Keyboard links/buttons | Unknown |
| Navigation | Mobile Navigation | Functional links remain in L03/L04 | No approved mobile variant | NavigationView / SessionView | Realm-specific reusable | Reading/focus order | Unknown; no bottom bar assumed |
| Navigation | Mega Menu | No source or current component | Unknown | NavigationView if later scoped | Candidate reusable | Disclosure/menu semantics chosen by behavior | Unknown |
| Navigation | Footer | No source or current component | Unknown | Approved content/link policy Missing | Candidate reusable | Landmark/link names | Unknown |
| Navigation | Breadcrumb | Functional PDP L04; PLP code | Current linked trail | ProductPage / CategoryPage breadcrumb | Reusable | Named nav/current location | Unknown target; wrap without reversing order |
| Input | Button | Admin ActionForm and refresh/logout | Submit, utility; busy/disabled/success in code | Owner operation / Problem | Reusable | Native button, focus, outcome | Unknown |
| Input | IconButton | No source/current icon-only control | Unknown | Action-specific | Candidate reusable | Accessible name and target | Unknown |
| Input | Text Input | L02/L03 Product/price/reason fields | Required/optional; disabled during submit | Typed owner request schema | Reusable | Associated label/instructions/error | Unknown |
| Input | Search Input | Catalog title/Brand/Category query code | Text query; public Search absent | AdminCatalogFilter; public Search future | Reusable within scope | Label, clear submission intent | Unknown |
| Input | Textarea | L02/L03 Product description | Default; busy disabled | ProductPatch.shortDescription | Reusable | Label, error, resize/reflow | Unknown |
| Input | Select | L02/L03 eligibility; category/Brand code | Current selected option | Reference DTO / SaleEligibilityChange | Reusable | Native semantics and label | Unknown |
| Input | Checkbox | L02/L03 SEO indexable | Checked/default | MetadataWrite.indexable | Reusable | Named checked state | Unknown |
| Input | Radio | No source/current control | Unknown | Future single-choice field | Candidate reusable | Group legend and arrow keys | Unknown |
| Input | Switch | No source/current control | Unknown | Future boolean command | Candidate reusable | Named checked state; no surprise save | Unknown |
| Commerce | ProductCard | PLP source code only | Image/no image; optional Brand; price/availability | ProductCard | Reusable | Semantic article and real named links | Unknown |
| Commerce | ProductImage | L02–L04 and Media helper | Ready derivatives; primary eager/other lazy in code | MediaView / MediaUsage | Reusable | Contextual alt; dimensions | Unknown target geometry |
| Commerce | Price | L02–L04 | Base IRR; unavailable price text in code | OfferView.selling / PriceCurrent | Reusable | Explicit unit/base-price label | Unknown |
| Commerce | DiscountPrice | No rendered final/source component | Comparison exists in schema only | OfferView.comparison; policy dependent | Candidate reusable | Explain comparison without color alone | Unknown |
| Commerce | Badge | Plain statuses in functional UI; no designed badge | Target variants Unknown | Product status / eligibility | Candidate reusable | Text conveys meaning | Unknown |
| Commerce | StockState | L02 zero / L03 positive / L04 unavailable | Available/unavailable/unknown in code | OfferView.availability / InventoryBalance | Reusable | Named state, no color-only meaning | Unknown |
| Commerce | QuantitySelector | No source; purchase flow absent | Unknown; Admin adjustment is a different control | Cart/Checkout future; no current authority | Deferred candidate | Label/bounds/error if authorized | Unknown |
| Commerce | SKU/Variant Selector | No final selector; simple SKU editor exists | Empty signature only; advanced axes disabled | ProductPage.options/skus; future config gated | Deferred candidate | Named selection and unavailable choices | Unknown |
| Information | Tabs | No source/current component | Unknown | Page-specific content contract | Candidate reusable | Tab/tabpanel keyboard semantics if chosen | Unknown |
| Information | Accordion | Native Admin details/summary (L02/L03) | Open/closed sections; history | Owner reads/history | Reusable disclosure; content-specific | Native disclosure name/state | Unknown; no PDP transformation inferred |
| Information | Alert | Admin alert/status source; readiness warnings L02/L03 | Error/success/readiness text | Problem / Readiness | Reusable | Appropriate announcement; actionable message | Unknown |
| Information | Tooltip | No source/current component | Unknown | No new API implied | Candidate reusable | Keyboard/touch access; not sole label | Unknown |
| Information | Divider | Visible functional section separation L02/L03 | Default | None | Candidate reusable | Decorative or semantic separator by meaning | Unknown |
| Information | Chip | No source/current component | Unknown | Filter/selection contract if introduced | Candidate reusable | Name/remove action if interactive | Unknown |
| Information | Tag | No source/current component | Unknown | Content/status field if introduced | Candidate reusable | Text meaning; link semantics if linked | Unknown |
| Overlay | Modal | No source/current component | Unknown | Existing command/query as applicable | Candidate reusable | Focus entry/return, close, modality | Unknown |
| Overlay | Drawer | No source/current component | Unknown | Navigation/filter policy if introduced | Candidate reusable | Focus/close and correct modal behavior | Unknown |
| Overlay | Dropdown | Native Select only; no custom dropdown | Unknown | Existing reference/query | Candidate reusable | Behavior-appropriate keyboard semantics | Unknown |
| Overlay | Popover | No source/current component | Unknown | No new API implied | Candidate reusable | Dismissal and focus relationship | Unknown |
| Navigation/Data | Pagination | PLP prev/next links; Admin cursor/history code | First/middle/last/empty governed by API | pageInfo / signed cursor | Reusable, separate page/cursor variants | Named navigation and real public links | Unknown |
| Navigation/Data | FilterGroup | No public filter UI | Unknown | CategoryPage.facets; future supported filters | Deferred candidate | Group labels and announced results | Unknown; drawer not assumed |
| Navigation/Data | SortControl | No public sort UI | Unknown | Future allowlisted sort query | Deferred candidate | Named control and order announcement | Unknown |
| States | Skeleton | No source/current component | Unknown | Request progress only | Candidate reusable | Decorative; meaningful busy status separately | Unknown |
| States | Spinner | Text busy status only; no spinner | Unknown | Request progress only | Candidate reusable | Accessible status/reduced motion | Unknown |
| States | EmptyState | Catalog/history/PLP empty text in source | Empty catalog/history/category | API empty items/pageInfo | Reusable shell; contextual copy | Explain empty condition/recovery | Unknown |
| States | ErrorState | Admin generic errors; gateway outage behavior | Problem/status fallback | Problem / gateway 503 | Reusable shell; realm-specific copy | Announce safe actionable error | Unknown |
| States | PermissionDenied | ActionForm maps denial; no dedicated screen | 403 message | Problem / current API grants | Reusable staff state | No sensitive resource/grant disclosure | Unknown |
| States | NotFound | Admin L01; Storefront not-found code | 404 | Route/API not-found | Realm-specific reusable | Heading/recovery links; real HTTP status | Unknown |

Page-specific compositions are Homepage sections (Missing composition policy), PLP aggregate, PDP content/gallery and Admin Product editor owner forms. A shared component must not merge Pricing/Inventory/Product authority or staff/public navigation. Preserve stable IDs, explicit Money units, semantic content and current API ownership while reusing presentation.
