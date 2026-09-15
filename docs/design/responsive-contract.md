# Responsive contract — evidence and gates

## Canonical responsive contract — Phase 06A.2

R01 §6/10 recovers RTL-first mobile navigation, highly discoverable Search, full-screen filters, scannable grids and 44px touch targets (**Recovered Requirement**). The following exact behaviors/breakpoints are **Recommended Responsive Rule**, not recovered viewport measurements. They supersede the historical Unknown transformation gate below for canonical Storefront scope. Exact values are centralized in [tokens](canonical-design-tokens.md).

| Component | Compact: below 48rem | Medium: 48rem to below 64rem | Wide: 64rem to below 80rem | Large: at least 80rem |
| --- | --- | --- | --- | --- |
| Container / gutter | Full width, 1rem gutter | 1.5rem gutter | 2rem gutter | 80rem max including 2rem gutters |
| Header / Search | Identity + full-width Search rows; category drawer | Same compact shell, more space | One primary row, prominent Search, Account/Cart if supported; separate nav row | Same wide behavior |
| Public mobile nav | Available high-priority destinations, bottom safe-area | Same | Removed; corresponding desktop entries remain reachable | Same wide behavior |
| Category navigation | Modal full-height drawer at inline-start | Same | Named navigation + disclosure groups in normal document flow | Same |
| Product grid without sidebar | 2 columns only when each >=9rem, otherwise 1 | 3 columns | 4 columns | 5 columns |
| PLP grid / filters | Same compact grid; full-screen FilterDrawer when functional | 3-column grid; full-screen FilterDrawer | 15rem sidebar and 3-column main grid | 15rem sidebar and 4-column main grid |
| PDP | Identity, gallery, primary facts, trust, detail stacked | Same one-column sequence | Identity above two equal gallery/facts regions; details below | Same |
| Product media | Reserved 1:1 contain; thumbnails if multiple | Same | Same ratio; larger available area | No arbitrary upscaling |
| Typography / sections | Page 1.75rem; section gap 2rem | Page 1.75rem; gap 3rem | Page 2rem; gap 4rem | Same |
| Product detail disclosure | Semantic sections/details; warnings available | Same | Same semantics, no automatic tab swap | Same |
| Footer | Stacked named groups | Wrap where labels fit | Grouped columns | Same |

All grids may reduce columns if intrinsic content or user text settings violate the minimum/fit requirement; never reduce font size to force a count. The 320px test may use one card column. Breakpoints respond to CSS viewport width and user settings, not user-agent/device assumptions. No carousel conversion replaces a grid at mobile widths.

### Focus and overflow acceptance

Recommendation: measure actual sticky-header/mobile-nav heights, reserve space and set safe scroll offsets. Disable stickiness when necessary on short/zoomed or keyboard-open viewports. Overlay body scroll is independent, background position preserved, close/Escape and resize clean up locks. Focus moves to an equivalent visible target if its compact/desktop trigger disappears. No CSS order reversals, clipped long Product names/amounts or horizontal page scrolling; only truly two-dimensional tables may have their own labelled scroll region.

Search/Cart/Account and advanced filters follow [shell](storefront-shell-spec.md) and [PLP](plp-spec.md) capability gates. Mobile target direction does not authorize those missing features. Admin still requires its separate visual task; Storefront breakpoints do not prescribe its final layout.

Validate [mobile cases](mobile-experience-spec.md) and widths on both sides of each boundary during implementation. The source-free first baseline is reviewed against these behaviors, then used for regression; it is not a recovered tablet/screenshot design.

## Historical responsive evidence — original Phase 06A

The remaining paragraphs preserve the initial intake findings. Their Unknown target values describe that earlier phase only and are superseded above where canonical scope is defined.

**Approved responsive sources: Missing. Final transformations and CSS breakpoints: Unknown.** No final numeric breakpoint is selected. See [manifest](design-manifest.md) for distinction between raster/frame/viewport dimensions and local test evidence.

Confirmed technical evidence: the Phase 05 E2E uses a 390 × 844 mobile viewport. Local Admin captures measure 1280 × 4398 and 390 × 4151 pixels; their height is full-page content. L02/L03 visibly retain the same functional section sequence with narrower stacked forms. This is Observed temporary implementation behavior, not a Confirmed target transformation. L04 has no desktop PDP counterpart. No tablet design exists in this intake.

| Potential transformation | Final contract classification | Evidence needed / implementation constraint |
| --- | --- | --- |
| Desktop header → mobile header | Unknown | Paired approved shell frames; retain accessible identity/navigation |
| Desktop navigation → drawer or other mobile navigation | Unknown | Mobile closed/open state and interaction; no drawer or fixed bottom nav assumed |
| Multiple columns → fewer/single column | Unknown | Paired PLP/PDP sources; do not scale the desktop image down |
| Sidebar filters → mobile filter drawer | Unknown | Filters are future UI; source plus supported backend/query policy required |
| Gallery → mobile gallery | Unknown | No approved gallery interaction, crop, order or aspect ratio |
| Tabs → accordion | Unknown | No source shows this transformation; retain semantic/crawlable content if later chosen |
| Information reordering | Unknown | Reading/focus order must agree with visual order; no CSS order hack |
| Sticky mobile action area | Unknown | No approved evidence; purchase actions remain disabled/out of scope |
| Grid columns/gutters change | Unknown | Exact columns/spacing cannot be extracted from temporary CSS |
| Hidden/condensed content | Unknown | Core Product/SEO and navigation information must remain available |
| Long Persian/Latin strings reflow | Inferred implementation need | Verify realistic long labels/SKUs; no target wrap measurements available |

Confirmed project requirements: separate mobile and desktop evaluation; CSS logical properties and RTL; semantic reflow, readable zoom, keyboard access and current facts from one DTO. Tablet/intermediate-width and landscape tests should find overflow/overlap once a real design exists; they do not establish a supplied tablet design. Proposed test widths belong to [visual regression](../testing/visual-regression-strategy.md), not CSS tokens.

Acceptance gate: pair each target transformation with source IDs and status, identify content priority changes, resolve material accessibility/SEO conflicts, then derive breakpoints from metadata or explicitly reviewed layout constraints in the authorized implementation phase.
