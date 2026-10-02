# Storefront UI/UX/AX Polish Pass 2 — 2026-10-02

## Current state

The first parity pass aligned the Storefront shell and visual language with the canonical Daromarket direction, but live browser review still showed four usability gaps:

- PLP cards were visually noisy because every product had a dominant green CTA.
- Product titles and commercial facts produced uneven card rhythm.
- PDP separated Product identity from the actual purchase column, weakening hierarchy.
- 320px layouts kept two narrow product columns and reduced readability.

## Decision

- Keep the existing canonical design tokens, trust palette, RTL behavior and server/API contracts.
- Add a second, isolated presentation layer rather than rewriting the design system foundations.
- Clamp ProductCard titles to two lines, normalize commercial area height, show availability with a small status dot and demote the compact Add CTA to a lower-noise trust surface.
- Keep 390px product discovery at two columns, but switch 320px-class viewports to one readable column.
- Make PLP result count and sort controls more scannable, make desktop Brand filtering progressively visible and bound its internal scroll height.
- Recompose PDP so Gallery remains one column while Brand, title, summary and the complete purchase box live together in the other column.
- Merge price, promotion, availability and cart actions into one coherent purchase surface without changing sale/cart authority.
- Improve the single-category Homepage presentation without inventing additional merchandising content.
- Preserve the existing mobile bottom navigation, 44x44 target policy and no-horizontal-overflow requirement.

## Browser validation

Validated against live local data, not fixtures:

- Hair-care PLP: 24 live ProductCards.
- Search for «شامپو»: 24 rendered page results with desktop filter workspace.
- 390px PLP: two columns, no horizontal overflow.
- 320px PLP: one 288px product column, no horizontal overflow.
- PDP: live Eviderm anti-hair-loss shampoo, enabled Add-to-Cart and coherent desktop/mobile buy box.
- Cart flow: Add-to-Cart → Cart works when tested with the configured public origin `http://localhost:3000`.
- A `127.0.0.1:3000` mutation correctly receives 403 because the commerce proxy enforces same-origin/CSRF against the configured public origin. No security relaxation was made.
- Mobile Cart and Checkout: no horizontal overflow; purchase progress and form flow remain usable.

## Validation

- Typecheck: PASS.
- Unit tests: PASS, including 59 Storefront tests.
- Lint: PASS.
- `git diff --check`: PASS.
- Integration: 10/10 PASS.
- Next production compile: PASS.
- Next TypeScript: PASS.
- Static generation: PASS.
- Final standalone packaging is still blocked only by the existing Windows `EPERM` symlink restriction.

## Trade-offs

The local Homepage remains sparse because the currently published Home Template contains only a small amount of merchandising content. This pass improves how sparse authoritative content is presented but intentionally does not fabricate banners, collections, brands, categories, trust claims or campaign content.

Desktop Brand filtering uses progressive CSS enhancement for expanded discovery while preserving the native `details` interaction as the baseline behavior. Mobile keeps the compact native disclosure pattern.
