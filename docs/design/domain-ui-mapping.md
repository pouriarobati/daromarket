# Domain ↔ UI mapping

## Phase 06A.2 canonical handoff

[Canonical specifications](canonical-design-principles.md) now supply target component behavior; final visual source assets remain Missing. This owner mapping is unchanged in authority. Updated [ProductCard](product-card-spec.md), [PDP](pdp-spec.md) and [Admin principles](admin-ux-principles.md) explicitly preserve current Money, Inventory, Media, publication and permission boundaries; no new governance badge can be inferred from commerce eligibility.

## Original Phase 06A evidence

**Confirmed implementation mapping, not observed final design.** Source assets for all target elements are Missing. Evidence: [canonical OpenAPI](../../packages/api-contracts/openapi.json), [Storefront renderer](../../apps/storefront/src/CommerceDocument.tsx), [Admin implementation](../../apps/admin/src/CommerceApp.tsx), [operations](../implementation/phase-05-operations.md). Operation IDs below are actual current contract entries; exact paths appear in [API mapping](api-ui-mapping.md).

| Screen/component / element | Domain owner | API/query and returned field | Current implementation status | UI authority / notes |
| --- | --- | --- | --- | --- |
| PLP/PDP Product name / summary / body | Catalog Product | `storefront.category` items.title; `storefront.product` product.title/shortDescription/body | SSR text/body exists | Render owner text; no invented clinical copy |
| Brand | Catalog Brand (taxonomy module) | Public Product/Card brand; `admin.brand.list`, `admin.brand.create` | Optional Brand display/create/select | Optional association, never a publication blocker |
| Category / breadcrumb / main navigation | Catalog Category + SEO route | `storefront.navigation`, `storefront.category`, page breadcrumb | Root links/PLP/breadcrumb implemented | No guessed category IDs, hrefs or hierarchy |
| ProductCard / PDP images | Media bytes/manifests; Catalog contextual usage | Public media derivatives/alt; `admin.media.get`, `admin.product.media.list` | Ready sanitized media rendered; Admin upload/attach/alt/primary/order/detach | Only safe derivatives; never private source URL or browser storage credentials |
| Base price / Price | Pricing | Public offer.selling; `admin.price.current`, `admin.pricing.policy` | IRR display; Admin explicit Toman input | Format exact Money; server owns conversion/rounding; null is not zero |
| Comparison / discount display | Pricing, future Promotion policy | OfferView.comparison | Schema field exists; current renderer shows selling only | Final discount presentation Missing; no UI-calculated promotion or invented discount percentage |
| Availability / StockState | Inventory (SKU + StockLocation) | Public offer.availability; `admin.inventory.read` | Available/unavailable/unknown rendered; balances in Admin | Do not infer availability from publication or a missing price; never edit Product stock |
| Purchase action / eligibility | Catalog eligibility + Pricing/Tax/Checkout gates | OfferView.saleEligibilityStatus/taxStatus/consumerPayable/purchasable/issues | Online purchase explicitly inactive | No CTA can authorize sale; base price is not final payable; Cart/Checkout out of scope |
| Product URL / slug / canonical | SEO route registry with Catalog resource ownership | `storefront.route`, page.seo; `admin.seo.owner`, `admin.seo.reserve` | Route resolution/reservation/metadata implemented | UI displays owner path; does not own route identity |
| SEO fields / structured data | SEO metadata + authoritative page composition | page.seo, ProductPage.structuredData; `admin.seo.metadata.update` | Current metadata/JSON-LD SSR; Admin SEO form | Same current response for UI/meta/schema; no fabricated Offer |
| SKU code / enable state | Catalog SKU, separate aggregate | `admin.sku.list`, `admin.sku.create`, `admin.sku.enable`, `admin.sku.disable` | One simple SKU/empty options flow | Global stable identity, no arbitrary axes/variant implementation |
| Product draft content edit | Catalog Product | `admin.product.get`, `admin.product.update` | Title/summary/category forms | Keep version, authorization, safe validation and owner-specific writes |
| Publish button / blockers / warnings | Publication workflow coordinates owner interfaces | `admin.product.readiness`, `admin.product.publish`, `admin.product.unpublish` | Current readiness and capability-gated actions | Readiness query advisory; command rechecks under locks. Preserve Product/audit/Search/Outbox transaction |
| Eligibility selector | Catalog attributed sale-eligibility decision | `admin.product.eligibility` | Status/reason/policy reference form | Requires publish capability; no automatic approved value |
| Inventory opening / adjustment / history | Inventory | `admin.inventory.create`, `admin.inventory.adjust`, `admin.inventory.movements` | Explicit account/quantity delta/reason/history | Current account version, movement history and atomic invariants; zero allowed |
| Price change / history | Pricing | `admin.price.create`, `admin.price.change`, `admin.price.history` | Current replacement/reason/version/history | Separate timeline/version; scheduling remains gated |
| Staff login / visibility / denial | Identity + Admin authorization | `admin.identity.challenge`, `admin.identity.verify`, `admin.identity.session` | Real password/TOTP/session + capability-aware controls | Browser visibility supplementary; current API grants/resource checks always authoritative |
| Audit and durable recovery | Operations/Audit + Outbox owners | `admin.audit.search`, `admin.job.list`, `admin.job.action` | APIs exist; general operational UI absent | Safe purpose/reason/capabilities; no payload editing or queue-send substitution |

Search owns retrieval projection/candidate IDs only. Current PLP composition uses authoritative commerce reads; full Search UI is absent. Do not move price, inventory, eligibility, totals, publication rules, ID generation or retry correctness into component state. Local UI state may hold form drafts, disclosure state, selected IDs and request progress; committed facts come from current API responses.
