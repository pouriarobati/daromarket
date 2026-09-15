# Design coverage — Phase 06A

## Current canonical coverage — Phase 06A.2

2026-09-15: final screenshot coverage remains zero; the historical tables below are preserved and are **not** canonical-spec readiness counts. One recovered prose source R01 now supports the [canonical specification](canonical-design-principles.md). Complete here means the requested design behavior is specified; it does not claim implemented functionality or visual approval.

| Surface | Canonical specification coverage | Remaining implementation/input gate |
| --- | --- | --- |
| Foundations / controls / states | Complete; tokens, components, accessibility and state contracts | 06B implementation review, font/license verification and accepted screenshot baseline |
| Header / navigation / Footer / Search entry | Complete; shell and mobile contracts | Public Search, Cart, Account and some policy content absent; staged delivery explicitly defined |
| ProductCard / Category PLP | Complete; all current facts and future facet behavior specified | Actual advanced facets/sort/public query support needs separate authorization |
| PDP | Complete; gallery, identity, offer, content/governance and states | Current body preserved; new provenance/related/advanced attributes require contracts/content |
| Homepage | Complete; section hierarchy/data/empty/SEO rules | Actual home composition/merchandising/editorial data and approved copy |
| Search suggestions/results | Direction only | Separate public Search/API/relevance/interaction task; no fabricated full screen |
| 404 / service failure | Complete semantic/state requirements | Scoped implementation and visual baseline |
| Cart / Checkout / customer / orders | Deferred | Outside 06A.2 and 06B–G presentation scope |
| Admin | Operational principles complete; final visual design Missing | Dedicated Admin visual task; no Storefront-derived approval |

No canonical-spec completion changes the historical **21 Storefront / 25 Admin Missing final-screen records** below. See [implementation plan](../implementation/design-implementation-plan.md).

## Historical final-screen intake coverage

As of 2026-09-14, approved final visual sources available: **0**. [Manifest](design-manifest.md) records all inspected locations and four non-authoritative local functional screenshots. These screenshots do not increase final coverage.

Complete = sufficient approved evidence for the surface and its applicable viewports/states. Partial = some approved evidence, with explicit gaps. Missing = required source unavailable in this intake. Unknown = applicability or external existence not established. Desktop/mobile are Missing for the requested surfaces; tablet applicability is Unknown because none was supplied. This matrix inventories future scope, not authorization to build it.

## Storefront

| Surface | Desktop | Mobile | Tablet | Interaction/state coverage | Status |
| --- | --- | --- | --- | --- | --- |
| Global Header | Missing | Missing | Unknown | Missing | Missing |
| Main Navigation | Missing | Missing | Unknown | Missing | Missing |
| Mobile Navigation | Missing | Missing | Unknown | Missing | Missing |
| Footer | Missing | Missing | Unknown | Missing | Missing |
| Homepage | Missing | Missing | Unknown | Missing | Missing |
| Category / PLP | Missing | Missing | Unknown | Missing | Missing |
| Search Entry | Missing | Missing | Unknown | Missing | Missing |
| Search Suggestions | Missing | Missing | Unknown | Missing | Missing |
| Search Results | Missing | Missing | Unknown | Missing | Missing |
| Product Detail | Missing | Missing | Unknown | Missing | Missing |
| Cart | Missing | Missing | Unknown | Missing | Missing |
| Checkout | Missing | Missing | Unknown | Missing | Missing |
| Authentication | Missing | Missing | Unknown | Missing | Missing |
| Account | Missing | Missing | Unknown | Missing | Missing |
| Addresses | Missing | Missing | Unknown | Missing | Missing |
| Order History | Missing | Missing | Unknown | Missing | Missing |
| Order Detail | Missing | Missing | Unknown | Missing | Missing |
| Content / Blog | Missing | Missing | Unknown | Missing | Missing |
| Static Pages | Missing | Missing | Unknown | Missing | Missing |
| 404 | Missing | Missing | Unknown | Missing | Missing |
| Error / Service Failure | Missing | Missing | Unknown | Missing | Missing |

Storefront: **0 Complete, 0 Partial, 21 Missing**. Component placement, interactions, breakpoints and approval outside this intake remain Unknown. Cart/Checkout/Account and other future screens remain separately scoped.

## Admin / Backoffice

**Admin Final Visual Design: Missing**

| Surface | Desktop | Mobile | Tablet | Interaction/state coverage | Status |
| --- | --- | --- | --- | --- | --- |
| Admin Login | Missing | Missing | Unknown | Missing | Missing |
| Navigation | Missing | Missing | Unknown | Missing | Missing |
| Dashboard | Missing | Missing | Unknown | Missing | Missing |
| Products List | Missing | Missing | Unknown | Missing | Missing |
| Product Editor | Missing | Missing | Unknown | Missing | Missing |
| Brand Management | Missing | Missing | Unknown | Missing | Missing |
| Category Management | Missing | Missing | Unknown | Missing | Missing |
| SKU / Variant Editing | Missing | Missing | Unknown | Missing | Missing |
| Media Management | Missing | Missing | Unknown | Missing | Missing |
| Pricing | Missing | Missing | Unknown | Missing | Missing |
| Price History | Missing | Missing | Unknown | Missing | Missing |
| Inventory | Missing | Missing | Unknown | Missing | Missing |
| Inventory Adjustment | Missing | Missing | Unknown | Missing | Missing |
| Inventory History | Missing | Missing | Unknown | Missing | Missing |
| SEO | Missing | Missing | Unknown | Missing | Missing |
| Orders | Missing | Missing | Unknown | Missing | Missing |
| Order Detail | Missing | Missing | Unknown | Missing | Missing |
| Customers | Missing | Missing | Unknown | Missing | Missing |
| Users | Missing | Missing | Unknown | Missing | Missing |
| Roles | Missing | Missing | Unknown | Missing | Missing |
| Permissions | Missing | Missing | Unknown | Missing | Missing |
| Audit Logs | Missing | Missing | Unknown | Missing | Missing |
| Empty States | Missing | Missing | Unknown | Missing | Missing |
| Error States | Missing | Missing | Unknown | Missing | Missing |
| Permission Denied | Missing | Missing | Unknown | Missing | Missing |

Admin: **0 Complete, 0 Partial, 25 Missing**. Storefront design never supplies Admin coverage. L02/L03 show temporary functional Product editing only; the Phase 05 UI is not final design. Broader staff, roles, orders and customer screens are not claimed implemented.

See [screen analysis](screen-analysis.md), [component state matrix](component-state-matrix.md) and [missing states](missing-states.md). Missing supplied source is an intake blocker, not a claim that a screen does not exist elsewhere.
