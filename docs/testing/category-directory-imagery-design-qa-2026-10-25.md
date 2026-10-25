# Category directory visual QA — 2026-10-25

- Source visual: user attachment `image(20261025-121639).png` (566 × 880 px), Digikala category directory.
- Implementation: `apps/storefront/app/categories/page.tsx` and `src/shell/CategoryDirectory.tsx` on `feat/category-directory-imagery-20261025`.
- Implementation screenshot: not captured; preview runs on the user's separate Windows device.
- Target viewport: source image 566 × 880 pixels; CSS viewport and device pixel ratio unknown.
- Comparison state: root category selected, first nested section expanded.
- Full-view comparison: blocked pending a rendered capture of the feature branch at a matching viewport.
- Focused-region comparison: blocked for the image grid, category rail, labels, and bottom navigation.
- Browser interactions: not yet tested in a browser; native accordion/link markup covered by Storefront tests.
- Browser console: not yet inspected.

## Fidelity review pending capture

- Typography: existing IRANSansXV and shared typography tokens retained; visual match unverified.
- Spacing/layout: three-column mobile image grid, right-hand root rail, desktop fluid grid implemented; actual wrapping and clipping unverified.
- Color/tokens: existing Daromarket surface, border, focus and identity tokens used; contrast and screenshots unverified.
- Images: canonical `MediaView` derivatives rendered with existing responsive media validation; neutral circular fallback shown when no approved image exists. Real category imagery requires the parallel Admin upload work.
- Copy: group headings, named image tiles and “همه” category links implemented; line wrapping unverified.

## Findings

- [P1] Visual acceptance is blocked: the implementation has not been captured and compared at the same viewport and state as the reference.
- [P2] Images cannot be assessed until category media are assigned and the parallel Admin feature is integrated.

## Verification completed

- Storefront TypeScript typecheck: passed.
- Storefront unit/component tests: 169/169 passed.
- Storefront lint: passed.
- Storefront production build: passed.

## Next QA pass

Capture the feature branch in a browser with representative category images at 566 × 880 and desktop width. Verify rail selection, accordion expansion, tile navigation, image loading/fallback, responsive overflow and browser console; fix P0–P2 visual mismatches before merging.

final result: blocked
