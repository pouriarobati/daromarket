# Design source-of-truth policy

## Current canonical authority — Phase 06A.2

The [Phase 06A.2 request](phase-06a2-request.original.txt) explicitly authorizes recovering design direction without final mockups. Use [canonical principles and specification index](canonical-design-principles.md), [tokens](canonical-design-tokens.md) and [DDR-0001](../decisions/design/0001-canonical-recovered-specification.md). This section supersedes the historical mockup-only gate below for Storefront foundations; it does not approve final Admin visuals or runtime implementation.

Authority order: (1) current approved Phase 02–05 architecture and ADRs; (2) current approved domain/API contracts; (3) validated Phase 05 runtime behavior; (4) component-scoped approved visual sources such as the [Quick PDP visual target](quick-pdp-target.md); (5) recovered Daromarket UX/UI specification; (6) relevant dated current-site evidence; (7) explicitly documented new recommendations. An approved visual source may supersede presentation only for its recorded scope, never technical/security/business authority.

R01 is **Approved / Recovered Product & UX Design Specification** for the valid UX/UI direction expressly adopted by this request. This classification does not certify its old stack, research statistics, medical claims or historical stakeholder approval. Original DOCX is the archival source; Markdown is a qualified faithful working representation with a documented cover-title omission. See [manifest](design-manifest.md).

Label normalized source requirements **Recovered Requirement** with original section/backlog ID. Use **Recovered Exact Value** only for a value actually supplied (font identity and 44 × 44 minimum). Every new color hex, size, spacing, weight, breakpoint, radius, shadow and geometry must be **Recommendation** (or Current Recommendation / Recommended Responsive Rule). Current Contract labels identify the binding approved technical boundary. Evidence certainty remains Confirmed/Observed/Inferred/Unknown independently.

Architecture explicitly excludes historical Medusa/Payload/Vendure alternatives, Redis/OpenSearch defaults, alternate app/package roots, stale mutable caching and weakened ownership contracts. Preserve source bytes rather than editing those historical recommendations out of the archive; use the [conflict register](design-conflicts.md). No nonexistent PNG/Figma or Phase 05 test screenshot is final visual authority. Admin's final design remains Missing.

## Historical policy context

The following hierarchy and intake statements describe Phase 00–06A before recovery. Their missing-source observations remain evidence; their requirement to wait for mockups no longer blocks the scoped canonical Storefront specification above.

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
