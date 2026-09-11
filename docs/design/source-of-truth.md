# Design source-of-truth policy

## Project hierarchy

1. Approved project decisions.
2. Approved final design assets for visual UI.
3. Documented business requirements.
4. Observed existing Daromarket behavior.
5. Explicit assumptions.

## Rules

1. Approved final design assets are the visual source of truth. Record the evidence of approval in the [manifest](design-manifest.md).
2. Developers and coding agents must not redesign approved screens unless explicitly instructed.
3. Differences required for accessibility, responsive behavior, technical constraints, SEO, performance, or missing states must be documented rather than silently invented. Record the affected source, reason, proposed behavior, and approval status where applicable.
4. Desktop and mobile designs are responsive states of one coherent design system.
5. If only one viewport exists, infer responsive behavior conservatively and explicitly mark it **Inferred**. Do not claim an inferred viewport is a supplied design.
6. Missing loading, empty, error, disabled, and focus states must eventually be designed and implemented consistently with the design system. Record gaps now; this phase does not implement or fabricate them.
7. Existing Daromarket business behavior is not automatically replaced merely because a screenshot does not show it. Reconcile observed behavior with validated requirements during discovery.
8. Visual design does not override domain correctness, security, or transactional integrity.

## Evidence and preservation

Use Confirmed, Observed, Inferred, and Unknown labels. Preserve source files without modifying, resizing, or recompressing them. Retain filename provenance if files are renamed. Do not infer page types without visible evidence, fabricate missing screens, or assume Storefront designs define Admin UX.

The [coverage inventory](coverage.md) reports availability only; missing supplied screens are not automatically defects. No design source has been supplied in the inspected Phase 00 materials.
