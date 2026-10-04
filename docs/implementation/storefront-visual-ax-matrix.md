# Storefront Visual / AX Matrix Closure

Date: 2026-10-05

Status: **Implemented for SF-BL-024**.

## Scope

This slice closes the Storefront V2 visual/accessibility matrix after SF-BL-014 through SF-BL-023. It validates the shared shell, Home, product discovery/PLP/Search and PDP surfaces across compact mobile through wide desktop, and fixes issues discovered by the browser matrix rather than merely recording them.

## Coverage

- Responsive widths: 320, 375, 390, 430, tablet boundaries, 1023/1024/1025, 1279/1280/1281, 1440 and 1920 where relevant.
- RTL geometry and reading/interaction order.
- 44px minimum interactive targets on visible commerce/discovery controls.
- Keyboard skip-link/focus behavior.
- 200% text/reflow with increased letter/word spacing.
- Reduced-motion behavior.
- Forced-colors focus visibility.
- Rendered text contrast checks.
- Long Persian Product content, missing media, unavailable inventory, empty and error/not-found states.
- No-JavaScript navigation evidence using real first-party anchors.
- Canonical/robots behavior for invalid listing query states.

## Corrections made while closing the matrix

- Added explicit 320px containment/reflow rules for PLP, Search, Header/Search shell and ProductCard media sizing.
- Strengthened muted/control/disabled text contrast tokens.
- Added a visible focus treatment to shared primitives.
- Ensured the Header brand target has a full 44px minimum inline dimension.
- Raised desktop discovery-navigation links to the shared 44px minimum target.
- Kept the compact mobile Search submit action accessible while allowing the icon-only presentation at the narrowest width.
- Updated browser evidence to test only visible sort/filter targets instead of counting hidden responsive variants as 0x0 failures.
- Updated the browser harness for the current Home V2 horizontal mobile discovery shelves instead of enforcing the superseded one-column layout.
- Made 200% text-style injection compatible with the production CSP by reusing the rendered nonce.
- Added fail-closed noindex metadata for authoritative Home/dynamic-route upstream failures. This prevents a streamed Next.js error boundary from inheriting indexable root metadata.
- Test-mode Storefront builds use `next start` without standalone packaging so Windows can execute browser evidence without the OS symlink restriction. Production behavior is unchanged: standalone output remains required outside `DARO_ENV=test`.

## Next.js streamed status note

Next.js App Router can stream `notFound()`, redirects or route errors after the initial response has started, which can result in HTTP 200 at the outer response in this test configuration. Browser/gateway evidence therefore verifies the semantic outcome as well:

- invalid dynamic routes must render the not-found state and carry `noindex`;
- streamed redirects must contain the canonical destination;
- streamed upstream failures must remain `noindex`.

This does not redefine the API/domain error contract.

## Validation

- Storefront lint: PASS.
- Storefront typecheck: PASS.
- Storefront unit/regression tests: **67/67 PASS**.
- Test-mode Next.js production build: PASS.
- UI browser matrix: PASS, **14 viewports**, Chrome 154.0.8037.98, minimum resting text contrast **4.87:1**.
- Product Discovery browser matrix: PASS, **13 viewports**, minimum text contrast **4.69:1**.
- Search browser matrix: PASS, **9 viewports**.
- Storefront Shell/Home/PLP/PDP matrix: PASS, **13 shell viewports**, with the additional PLP/PDP breakpoint matrices recorded by the harness.
- Repository integrity and `git diff --check`: required before publication.

## Visual-regression baseline policy

Generated screenshots under `test-results/` are **review candidates only**. They are not approved visual-regression baselines until a human review explicitly accepts the redesigned surface. This preserves the SF-BL-024 requirement that automation must not freeze an unreviewed visual state.

## Result

SF-BL-014 through SF-BL-024 now form a closed Storefront Visual Redesign V2 delivery sequence. SF-BL-004 remains a continuous UX/AX epic for future bounded improvements rather than a claim that Storefront UX can never require further iteration.
