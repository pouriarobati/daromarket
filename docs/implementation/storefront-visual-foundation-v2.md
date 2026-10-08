# Storefront Visual Foundation V2

Date: 2026-10-04

Status: **Implemented for SF-BL-014**.

## Scope

This slice establishes the visual foundation for the Storefront V2 redesign without changing backend, API, SEO, pricing, inventory, Cart or Checkout business semantics.

Changed foundation layers:

- `apps/storefront/src/ui/tokens.css`
- `apps/storefront/src/ui/foundations.css`
- `apps/storefront/src/ui/primitives.css`

## Decisions

- Typography update 2026-10-08: use pinned self-hosted Vazirmatn Variable as the deterministic runtime face while tuning the type scale, weights and numerals toward the approved IRANSansXV/Snapp Market direction. IRANSansXV is not placed in the active stack unless an approved self-hosted webfont is explicitly wired with `@font-face`.
- Strengthen the Daromarket brand palette around a deeper teal family while keeping semantic success/warning/danger roles separate.
- Introduce a denser but more expressive typography scale for commerce surfaces.
- Expand spacing, radius, shadow and motion tokens so page work can stop inventing one-off values.
- Keep the existing 44px minimum interactive target.
- Add shared content-width, panel/card, muted-text and divider primitives.
- Keep focus-visible behavior explicit and preserve reduced-motion support.
- Establish the intended layering direction: tokens → foundations/primitives → commerce components → page compositions.

## Non-goals

- No ProductCard composition change in this slice.
- No Header/Search, Home, PLP, PDP, Cart or Checkout page redesign in this slice.
- No backend/API/data-model change.
- No new runtime dependency.

## Validation

- Repository integrity: PASS.
- `git diff --check`: PASS.
- Prettier check on changed CSS: PASS.
- Storefront lint: PASS.
- Storefront typecheck: PASS.
- Storefront tests: **67/67 PASS**.
- Next.js production build compiled successfully and completed TypeScript/page generation; Windows standalone packaging then failed on an OS-level `EPERM` symlink creation for the existing standalone output path. This is not a compile/type/test failure and is recorded as an environment limitation rather than hidden as a successful full build.

## Next slice

SF-BL-015 — ProductCard V2 redesign.
