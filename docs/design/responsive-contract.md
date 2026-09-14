# Responsive contract — evidence and gates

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
