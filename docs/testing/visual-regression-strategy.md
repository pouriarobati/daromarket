# Future visual regression strategy

Status: **plan only**. No screenshot suite ran in Phase 06A. Approved baseline sources are Missing; L01–L04 in the [manifest](../design/design-manifest.md) are functional outputs and must never become approved target baselines by default.

## Capture conditions

After approved source intake, capture at its actual CSS viewport dimensions when known. Inferred initial engineering test candidates are desktop **1280 × 900** (width matches the local desktop capture; height is a proposal) and mobile **390 × 844** (existing Phase 05 test viewport), not approved design frames or CSS breakpoints. Add an intermediate tablet-sized width (for example 768 × 1024, proposed only) if the scoped layout warrants it; test either side of subsequently chosen breakpoints and mobile landscape. Full-page screenshots and fixed-height viewport screenshots answer different questions. Record browser/version, OS, device scale, locale, timezone and viewport alongside each baseline.

Use deterministic controlled test records through existing guarded fixtures/APIs: stable Persian and mixed Latin text, long titles/SKUs, ready immutable images, known current base price, zero/unknown/positive stock and publication/permission variants. Never seed production with visual fixtures or expose real personal/staff data. Freeze test time only through supported isolated test mechanisms; do not alter production clocks. Remove random fixture suffixes from test data generation in a separately authorized test change, or mask only incidental identifiers with documented justification. Do not mask price, stock, validation errors or other behavior being tested.

Wait for the exact licensed font files (`document.fonts.ready` plus intended face availability), required images to decode and meaningful API/worker states to settle. Do not use arbitrary sleeps as readiness. Preserve real image dimensions/aspect ratios. Capture pending/failure states intentionally through controlled scenarios; do not falsely force all media ready. Stabilize time-dependent labels and motion with documented test conditions; separately verify reduced motion if animations are introduced.

## Coverage and review

Page-level baselines: approved global shell, PLP (populated/empty/page boundary), PDP (available/zero/unknown stock and missing price where valid), 404/503, and separately scoped Admin login/list/editor/denial. No screenshot can enable Cart/Checkout/Search/Admin expansion beyond the slice.

Component-level baselines are useful for reused Price/StockState, ProductCard, form inputs/actions, validation and any approved overlays. Pair default with focus-visible, disabled/loading/error and relevant selected states. Capture mobile and desktop transformations from the responsive evidence register, including long text and zoom/reflow. Keep keyboard/a11y checks alongside screenshots; images alone cannot prove focus order or correct HTTP/SEO/domain behavior.

Use meaningful-difference review: investigate shifted/missing content, clipping, overlap, changed hierarchy, wrong state/value, unavailable fonts/images and contrast regressions. Calibrate tolerances on repeat captures of the same accepted build; no arbitrary zero-pixel-difference gate or broad threshold that hides defects. Track exceptions with explanation and affected regions.

Intentional changes require a reviewed design/source or documented accessibility/technical adjustment, updated manifest/state/coverage links, before/after captures and a reviewer-approved baseline update. Never bulk accept all diffs or regenerate a baseline merely to make tests pass. Final acceptance includes source comparison and preserved behavior, not only comparison to the prior implementation screenshot.

## Scope of execution

Per presentation change: capture affected components/pages/viewports and exercise associated behavior. At a UI phase gate: combine the scoped route/state matrix, accessibility walkthrough, affected builds and targeted E2E. Full platform gate remains for defined milestones or high-risk cross-cutting/release work. This plan adds no dependencies or runtime configuration.
