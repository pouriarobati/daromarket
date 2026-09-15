# RTL / Persian implementation contract

## Phase 06A.2 canonical handoff

[Canonical typography/tokens](canonical-design-tokens.md) now retain recovered self-hosted Vazirmatn, define recommended size/weight/number treatment and logical layout. [Shell](storefront-shell-spec.md) and [responsive](responsive-contract.md) define navigation and directional behavior. The table below preserves current contractual requirements; its font/geometry/target-Unknown notes are historical and superseded where the canonical specifications supply explicit recommendations. No source screenshot or identity-normalization rule is invented.

## Original Phase 06A evidence

Source basis: [approved rendering requirements](../architecture/storefront-seo-architecture.md), [Money](../contracts/money.md), [Search normalization](../contracts/search.md) and inspected Phase 05 source. Approved visual sources remain Missing; the following are implementation requirements, not invented final styling.

| Area | Classification / requirement | Existing evidence / future check |
| --- | --- | --- |
| Overall direction and alignment | Confirmed: Persian pages use `lang="fa"`, `dir="rtl"`; logical start/end alignment and spacing | Storefront layout already declares both; verify Admin document and overlays retain direction; target alignments Unknown |
| Navigation and breadcrumbs | Confirmed: semantic link order must match reading/focus order; use logical properties | Current breadcrumbs are actual links; final separator/arrow design Unknown |
| Icons, arrows and chevrons | Inferred implementation need: mirror directional meaning only | Previous/next and disclosure meaning must survive RTL; do not mirror brand marks, media, universal symbols or all SVGs indiscriminately |
| Persian text | Confirmed: preserve source text and ZWNJ; readable connected glyphs | Font identity/weights Missing; test headings, long Product names and line wrapping with approved font |
| English/Latin text and SKU codes | Confirmed: preserve identifier bytes; isolate with `bdi`/appropriate `dir="ltr"` | Admin SKU uses `bdi dir="ltr"`; URLs use LTR; do not normalize SKU identity with search rules |
| Mixed strings | Inferred implementation need: isolate independently directed values rather than inserting invisible characters per page | Check punctuation, parentheses, units, versions and Latin brand names in Persian sentences |
| Phone numbers | Inferred requirement for later scoped identity/account forms: preserve plus sign and digit order in an isolated value | No approved phone-entry surface; validator/input policy must be decided with that feature |
| Prices and Toman labels | Confirmed: exact canonical IRR and centralized explicit Toman conversion; locale formatting is presentation only | Public functional UI labels base price in ریال; Admin input labels تومان. A future Toman display must use reviewed shared conversion, never float division or relabel IRR |
| Percentages / discounts | Inferred future display requirement; formula/policy is domain owned | Discount styling/rounding Unknown; never calculate a promotional offer from screenshot labels |
| Forms | Confirmed: associated Persian labels/instructions/errors; use input direction appropriate to value | Credentials/SKU/version input must preserve bytes; current TOTP expects six ASCII digits. Do not silently change accepted digit syntax during restyling |
| Search input | Confirmed: preserve entered display text; server `fa-search-v1` normalizes retrieval copies | Public Search not implemented; do not normalize route/phone/SKU identifiers using the search pipeline |
| Product specifications | Inferred future requirement: semantic term/value pairs; isolate units/Latin values | Configured advanced attributes not enabled; no invented specification schema or axis UI |
| Dates/history | Confirmed: UTC instants and explicit Jalali boundaries | Current history uses Persian locale formatting. Browser-local timezone behavior must not become an approved business timezone; label/decide display context in later UX |

Verification after implementation: Persian, Latin and mixed names; ZWNJ; long SKU; positive/negative Inventory delta; large exact Money beyond JS safe integer; URL punctuation; keyboard order and zoom on desktop/mobile. Use shared direction/formatting helpers where appropriate. No page-specific left/right overrides, identity rewrites, numeric truncation or string reversal.
