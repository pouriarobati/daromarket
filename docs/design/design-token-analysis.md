# Design token analysis — recovery update

## Phase 06A.2 disposition

R01 explicitly recovers Vazirmatn/self-hosted typography, the 44 × 44 minimum, trust/neutral/amber/error color direction and restrained grid/layout behavior. Exact new values are now defined in [canonical design tokens](canonical-design-tokens.md) and labelled **Recommendation**. Font identity and touch minimum alone are recovered exact values. No historical colors, sizes, breakpoints or geometry were discovered.

The original unknown-value analysis below remains intake history. Its mockup-only gate is superseded by [DDR-0001](../decisions/design/0001-canonical-recovered-specification.md); actual implementation contrast/font/reflow acceptance still remains to be executed in 06B. No CSS or runtime tokens changed.

## Historical Phase 06A token analysis

**Confirmed final visual tokens: none. Inferred final visual values: none.** The [manifest](design-manifest.md) contains no approved screenshot, editable design metadata, font package or component sheet. Temporary functional CSS and local test screenshots are excluded from token derivation. No CSS, tokens or components are implemented.

| Category | Candidate roles to extract after source intake | Current evidence / classification | Verification needed |
| --- | --- | --- | --- |
| Typography | Typeface/fallbacks, weights, font sizes, line heights; H1–Hn, body, caption, label and price styles | All values Unknown; Persian/Latin support is a Confirmed project requirement | Approved metadata or source-linked screenshot estimates; font identity, licensed files, Persian glyphs/digits and loading strategy |
| Colors | Background, surface, foreground, secondary/muted text, borders, brand/accent, success/warning/error, interactive states | All values Unknown; no palette approved | Exact metadata = Confirmed; screenshot sample/estimate = Inferred; rendered contrast review later |
| Geometry | Radius, card/input/button/image geometry, border thickness, shadows/elevation | All values Unknown | Distinguish image bounds from container geometry; inspect multiple instances/state sources |
| Spacing | Base rhythm, inline gaps, section spacing, card padding, form spacing | All values Unknown | Repeated evidence before claiming a shared scale; no invented base unit |
| Layout | Container width, grid, column count, gutters and alignment | All values Unknown | Compare actual desktop/mobile frames; confirm capture scale and viewport before measuring |
| Responsive | Viewports, typography changes, component transformations and layout constraints | Approved viewports Missing; breakpoints Unknown | Paired screens and metadata; full-page raster height is not a breakpoint |

Candidate semantic roles above are **Inferred organizational needs**, not approved names or numeric definitions. On intake record role, value/unit, source asset/frame, extraction method, confidence/status, responsive/state variation and unresolved conflict. Values read from exact design metadata are Confirmed; screenshot-derived values remain Inferred even if pixel sampling is precise. A measured color does not by itself prove accessible contrast in every use.

Required next evidence: approved representative shell/PLP/PDP desktop/mobile sources; typography identity/assets or approval of a documented fallback; approved brand assets and palette evidence; component/state specifications when available. Missing focus/error states can be documented for conservative derivation in a separately authorized Design System phase, never silently approved here.
