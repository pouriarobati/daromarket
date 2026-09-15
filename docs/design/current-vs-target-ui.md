# Current functional UI vs approved target

## Canonical preserve / replace / extend — Phase 06A.2

The [canonical specifications](canonical-design-principles.md) now define Storefront direction without final screens. They are not a pixel comparison. Current implementation evidence remains Phase 05; no runtime rewrite or new verification is claimed.

| Surface | Preserve | Replace in later authorized presentation work | Extend Later / gates |
| --- | --- | --- | --- |
| PLP | Current aggregate hydration, exact count/order/price/availability, zero-stock discoverability, safe images, links, per-page SEO and 404/503 | Temporary spacing/type/card/grid/breadcrumb/pagination presentation with [PLP](plp-spec.md) and [ProductCard](product-card-spec.md); show availability independently even when price absent | Full public sort/facets, category editorial body and Search need real contracts; no client filtering or new backend for visual reasons |
| PDP | Current Product body, Media, optional Brand, exact base amount, informational purchase state, same DTO for body/meta/schema, no fabricated Offer, route aliases/status | Temporary gallery/identity/facts layout, responsive typography and content disclosure with [PDP spec](pdp-spec.md) | Governed review/source fields, related Products, advanced variants, Cart/QuantitySelector and purchase flow are separate scope |
| Admin | Staff password/TOTP, current grants/CSRF/Origin, owner-specific saves, versions/idempotency/reasons, readiness, histories and Media guards | Temporary presentation only after dedicated final Admin design; improve labelled errors/save state/conflict context under [operational UX principles](admin-ux-principles.md) | Dedicated visual design, general operational dashboards/audit/jobs, advanced variants/scheduling and broader staff/customer features remain gated |

Presentation must not require backend replacement or combine valid owner commands. Distinguish absence of a new governed content field from invalidity of existing owner body text; preserve useful content. No price percentage, review badge, fake availability or permission is inferred for visual convenience.

## Historical Phase 06A comparison

The original target-Missing statements below describe final mockup availability. Canonical Storefront behavior is now specified above; Admin final visuals remain Missing.

**Approved targets: Missing for Admin, PLP and PDP.** Temporary styling is intentional Phase 05 scope, not architectural debt. Local [manifest](design-manifest.md) L02–L04 and inspected source establish current evidence only. No final visual comparison can be completed.

| Surface | Current functional implementation | Behavior to preserve | Presentation eligible for later replacement | Target / limits |
| --- | --- | --- | --- | --- |
| Admin | React/Router staff password/TOTP, Catalog list/query/create, Brand/Category creation, Product/SKU, Media, Pricing/history, Inventory/history, route/SEO and publish readiness/actions | Separate staff session; per-action capabilities; CSRF/Origin; owner versions/idempotency; reasons; explicit adjustment vs price revision; sanitized media/pending recovery; blockers vs warnings; publish/unpublish and safe errors | Approved typography/spacing/control styles, navigation structure and responsive arrangement when supplied | No final Admin source. General dashboard, operational job/audit UI, staff/roles UI not claimed. Advanced variants/scheduling remain excluded |
| PLP | Server category H1/breadcrumb/total; linked Product cards with image/Brand/base price/availability; empty text; previous/next links | Authoritative snapshot/totals, zero-stock discovery, exact Money, safe derivative dimensions, real Product paths, canonical/page status, no mutable cross-request cache | Approved grid/card typography/spacing/image presentation and supported query controls | No approved desktop/mobile PLP. Filters/general browse absent; no Product fetching per card or invented sorting |
| PDP | Server title/summary/body, Media, optional Brand, SKU base prices and availability, breadcrumb and online-purchase-disabled message; metadata/JSON-LD | Same current DTO for body/meta/schema; informational publication/zero stock; null final payable/no fabricated Offer; real 404/503; route aliases and SSR; no unauthorized purchase flow | Approved gallery/content/price layout, typography/spacing and responsive arrangement | L04 is temporary unavailable mobile state only. No approved desktop/mobile source; no advanced variants/reviews/cart inferred |

Current UX limitations to retain as explicit handoff work, not proof of final-design conflict: generic validation errors rather than full field mapping; Product edit 412 asks for refresh rather than a reconciliation view; initial Catalog refresh is not a complete loading/partial-failure design; Media polling has a bounded wait and manual check/attach recovery; reference pickers are bounded. Target UX must improve only within a separately authorized slice and preserve owner contracts.

Future reviewers should compare behavior assertions before/after each presentation slice, using [missing states](missing-states.md) and [visual regression strategy](../testing/visual-regression-strategy.md). A prettier screenshot is insufficient acceptance if any working owner command, status, security guard or public SEO fact disappears.
