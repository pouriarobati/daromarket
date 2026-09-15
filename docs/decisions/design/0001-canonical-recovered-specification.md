# DDR-0001 — Canonical design input from recovered specification

Date: 2026-09-15. Status: **Accepted design-input method under the Phase 06A.2 request**. Exact new visual values remain Recommendations for 06B implementation review. This is a design decision record, not a replacement architecture ADR.

## Context

Original Phase 06A was PARTIAL: no approved final PNG/Figma sources existed. R01, a dated Persian redesign document, was subsequently recovered as a preserved DOCX and working Markdown. It contains usable UX/accessibility/IA requirements and obsolete technology recommendations. [Manifest and provenance](../../design/design-manifest.md) record its exact limits, including the working Markdown's omitted cover title. No historical pixel approval can be inferred.

## Decision

Use the recovered Daromarket redesign specification plus the approved and validated Phase 02–05 architecture as canonical design input. Authority is architecture/ADRs → current domain/API → validated Phase 05 behavior → recovered UX/UI → relevant historical site evidence → explicit new recommendations. The [canonical entry point](../../design/canonical-design-principles.md) and linked specifications define the production Storefront direction.

Unprovided exact colors, spacing, type sizes, breakpoints and geometry are **Recommendation**, never **Recovered Exact Value**. The recovered requirements can guide implementation without missing mockups. [Conflict filtering](../../design/design-conflicts.md) excludes obsolete stack, mutable caching, purchase/publication and mandatory reviewer implications that conflict with current contracts. Admin receives only [operational principles](../../design/admin-ux-principles.md); no final Admin visual design is approved.

## Alternatives and trade-offs

- Waiting indefinitely for PNG/Figma preserves the possibility of historical pixel fidelity but leaves basic implementation decisions undefined.
- Copying the entire historical document would silently replace first-party commerce and current security/data contracts; rejected.
- Inventing isolated page styling would make components inconsistent and obscure approval provenance; rejected.
- Canonical recommendations provide coherent, reviewable defaults now. They require an explicit implemented-baseline review and cannot prove the intended appearance of an unavailable historical screen.

## Consequences and change control

06A can be complete after canonical specification recovery; 06B foundations are ready for a separately authorized implementation task. This record does not authorize runtime work, new dependencies, Cart/Checkout/Payment/customer identity, CMS integration or backend expansion. Search/facets/Homepage data and governed health content retain dependency gates.

Future approved Figma/screens may supersede presentation decisions by recording provenance, the token/component change, accessibility/SEO/authority impacts and reviewed baseline changes. They cannot silently replace business rules. Source bytes and original Phase 06A PARTIAL evidence remain preserved. [Validation strategy](../../testing/visual-regression-strategy.md) compares against approved implemented baselines, not nonexistent mockups.
