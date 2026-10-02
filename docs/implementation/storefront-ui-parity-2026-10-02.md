# Storefront UI/UX/AX Parity Pass — 2026-10-02

## Previous decision

Phase 06 established the canonical RTL design system, responsive shell and functional Home/PLP/PDP/Search/Cart surfaces. It intentionally prioritized contract correctness and accessibility over final visual parity.

## Reason for change

Visual QA against the selected Daromarket direction showed that the shipped Storefront still looked like a functional foundation: navigation hierarchy was generic, mobile lacked the intended persistent primary navigation, Product cards had no purchase CTA after Cart became production-capable, and legacy Phase 05 presentation CSS was still loaded.

## Decision

- Keep the existing canonical design tokens and dark-teal trust direction; do not introduce a new visual concept.
- Recompose the shell as Brand + prominent Search + Account/Cart actions, with discovery navigation separated below.
- Add persistent mobile Home/Search/Cart/Account navigation using only verified routes.
- Add a compact Add-to-Cart action to Product cards only when the authoritative offer is cart-eligible, in stock and has a valid selling price.
- Preserve PDP Cart authority and disabled/error behavior.
- Remove the obsolete Phase 05 `public/functional.css` presentation import.
- Add a Storefront visual integration layer covering Home, ProductCard, PLP/Search, PDP, Cart and Checkout without changing domain/API contracts.
- Do not fabricate Homepage banners, categories, collections, trust claims or merchandising content when Admin Home Template data is absent.

## Validation

- Typecheck: PASS.
- Unit tests: PASS, including 59 Storefront tests.
- Lint and `git diff --check`: PASS.
- Integration suite: PASS, 10 tests.
- Browser QA: 320px and 390px have no horizontal overflow; Search is 50px high; mobile navigation targets exceed 44x44; live category renders 24 products in a two-column mobile grid.
- Production Next compile, TypeScript and static generation: PASS. Final standalone packaging remains blocked only by the existing Windows `EPERM` symlink restriction.

## Trade-offs

The current local Homepage remains visually sparse because its published Home Template contains very little merchandising data. The Storefront intentionally renders that authority rather than inventing fallback content. Full Homepage density therefore requires Admin-managed real banners, collections, landing rows and category content, not additional hard-coded UI.
