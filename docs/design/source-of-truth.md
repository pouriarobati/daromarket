# Design source-of-truth policy

## Project hierarchy

1. Approved project decisions.
2. Approved final design assets for visual UI.
3. Documented business requirements.
4. Validated Phase 05 implementation for this design handoff; historical existing-site observations retain their discovery context.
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

## Phase 06A intake

The [Phase 06A request](phase-06a-request.original.txt) authorizes source analysis and documentation, not final UI implementation. Architecture/domain decisions take precedence over visuals for security, RBAC, pricing, inventory, SEO, accessibility, Search, data ownership and transactional Outbox guarantees. Record evidenced conflicts in the [register](design-conflicts.md).

Use **Approved** only with explicit final-source approval evidence; **Confirmed** for verified source metadata or approved decisions; **Observed** for visible source content; **Inferred** for justified interpretation; **Unknown** when evidence is insufficient; **Missing** when the required source is unavailable in the inspected intake. Missing here does not assert nonexistence elsewhere. Coverage uses Complete/Partial/Missing/Unknown separately from approval.

Ignored test screenshots and Phase 05 CSS are functional evidence, never final-design authority. No screenshot-derived value is an exact design token. Preserve original bytes and hashes; any necessary analysis derivative must be separate and labeled `Derived — Not Source of Truth`. No new final/supporting/derived directory is needed until actual source intake benefits from it.
