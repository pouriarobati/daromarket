# Canonical ProductCard

## Phase 06D.0 business closure

Completed 2026-09-17: [Product Discovery contract](../product/product-discovery-contract.md) and [DDR-0002](../decisions/design/0002-product-discovery-semantics.md) resolve the conditional semantics below for separately authorized 06D. One canonical simple-SKU card retains image, optional Brand before dominant full title, optional neutral comparison, base price, independent availability and the real PDP link. **Display Toman through the approved central Money presentation boundary**; authoritative API/domain amounts remain exact IRR. The backend-only helper creates mandatory 06D utility prerequisite P1, not permission for a public IRR workaround. Comparison strictly greater than valid selling may be labelled `قیمت مقایسه‌ای` without strikethrough or prior-price/discount claim. No percentage, savings amount, generic discount badge, structured ProductMeta, merchandising badge or relationship module is authorized. Only Inventory status has current badge-like semantics. The historical candidate list below is constrained by this closure, not an instruction to implement every candidate. Runtime remains unchanged in 06D.0.

## Canonical presentation baseline

Version 1.0. **Recovered Requirement:** consistent price/discount/availability/Brand/action across viewports (R01 DES-03); scannable grids (R01 §6). All exact layout and interaction choices here are **Current Recommendation**, constrained by the current [ProductCard/OfferView API](../../packages/api-contracts/openapi.json), [Pricing](../domain/pricing.md), [Inventory](../domain/inventory.md) and [Media](../domain/media.md).

## Responsibility and information order

A card helps a visitor distinguish a Product and open its real detail page. It is not a purchase form. Render a collection as ul/li with an article and appropriate heading (normally h2 under the PLP H1; h3 within a Homepage H2 collection).

1. Reserved square ProductImage with contain fit and safe derivative dimensions.
2. Optional Brand, visually secondary, followed by full Product title as the primary named link. Keep the visible reading order and DOM order identical.
3. At most one compact ProductMeta line for structured form/count if later supplied; do not parse these from the title.
4. Truthful labelled comparison amount if applicable, followed by stronger selling/base price and explicit currency unit.
5. Explicit availability; purchase restriction explanation only when needed to avoid implying purchase capability.

The title link uses DTO path and full title. Recommendation: one enclosing image-and-title anchor with empty alt on the duplicate linked image, so the title provides one destination name; retain contextual alt on separately informative images. Do not nest links/buttons inside this anchor or make the whole article a JavaScript click target. Optional Brand links require a real supported destination; currently display Brand as text. No stars, favorites, compare, countdown, delivery promise or Add-to-Cart without a separately authorized feature.

## Data and fallback contract

| Field / condition | Display | Required boundary |
| --- | --- | --- |
| id, path, title | Stable key, crawlable destination and full meaningful name | Never synthesize slug; malformed/missing required API data is a contract error, not a fake card |
| media present | Ready sanitized derivative, intrinsic width/height, srcset/sizes tied to actual grid | No private source/quarantine URL; no per-card fetch |
| media absent or image fails | Same-size neutral placeholder plus concise missing-image text where helpful | Placeholder is UI state, not fake Product photography; Product link remains usable |
| brand absent | Omit Brand row without an empty badge | Brand is optional and never a publication blocker |
| offer.selling present | Display Toman; base label only because priceBasis=base_sellable while consumerPayable is unresolved | Exact IRR source through shared lossless formatter; implement/test P1 in 06D, no Number arithmetic |
| offer or selling absent | Price unavailable message, never zero/free | Render availability independently if supplied, even without price; absence is not out of stock |
| comparison absent/equal | Omit comparison and discount treatment | No fabricated savings |
| comparison greater than selling | Show only approved truthful comparison meaning with explicit label | No claim of prior price or active promotion based solely on arithmetic; no locally computed percentage |
| availability=available | Current available label | Does not imply purchasable; server eligibility/tax/purchase gates still apply |
| availability=unavailable | Clear neutral unavailable text; full-color image/title and Product link retained | Published zero-stock Products remain discoverable; do not remove or resort locally |
| availability=unknown / absent offer | Explicit unknown availability | Do not substitute zero or in-stock; API outage is a page failure, not unknown-stock cards |
| purchasable=false / consumerPayable=null | Informational card; Product-detail navigation only | No enabled purchase CTA, final charge or Offer schema |

DiscountBadge is conditional on authoritative approved discount semantics. The current DTO contains comparison Money but no approved percentage claim field; percentage badges stay absent. Future DTO changes need owner/API review. A card does not compute sale eligibility, sort priority, stock count, total results or savings.

## Geometry, mobile and states

Use radius.card, surface, decorative border and no default shadow. Padding space.3 compact / space.4 wide; inter-group gap space.2. Image 1:1; full titles wrap without ellipsis or fixed clipping height. Cards may stretch to row height with the price/status group aligned at the block end, while preserving DOM order. Minimum width and 1/2/3/4/5-column rules come from [tokens](canonical-design-tokens.md), including reduced columns when labels need room.

Hover changes the linked text treatment, not card scale. Keyboard focus outlines the actual link using common focus tokens. Unavailable is a data state, not disabled-link styling. Avoid a badge stack; at most one truthful discount indicator and one availability line. Long exact prices may wrap at safe grouping boundaries but cannot be truncated or reformatted imprecisely. Mobile keeps image/name/price/status visible in the same order; no hover-only facts.

## Acceptance cases for 06D

Use isolated fixtures for optional Brand, long Persian title/ZWNJ, mixed Latin name, very large exact Money, missing/failed image, priced/unpriced, available/zero/unknown inventory and unresolved purchase eligibility. Assert full accessible link name and real href, exact price/unit, retained zero-stock link, no percentage invention and no per-card requests. Compare compact/wide and focus screenshots against the reviewed implemented baseline. Verify ProductCard consumes only the page's current aggregate, consistent with page count and structured data. These are future checks; no runtime suite runs in 06A.2.
