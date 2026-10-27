# Category rail visibility — 2026-10-28

The mobile category directory used fixed viewport deductions, allowing the last root and the bottom of the scroll pane to sit behind a populated basket on some device sizes. Its scrollable root rail also had no explicit continuation cue.

CategoryDirectory now measures the rendered navigation/basket boundary and the directory top. ResizeObserver and viewport resize handling keep the pane within available space; child-list observation handles basket mount/unmount. The CSS fallback remains for initial rendering. A separate 44px continuation button appears only while more roots remain below, scrolls the rail, and respects reduced motion. Desktop layout, taxonomy, routes, cart operations and provider settings are unchanged.

Changed files: CategoryDirectory.tsx, mobile-navigation.css, the existing UI/UX browser suite, and project status.

Validation (Node 24.21.0 / pnpm 12.3.4 / Chromium 156.0.8078.4): frozen install, repository lint, Storefront typecheck, 196 Storefront tests, Webpack production build and 10 browser UX groups passed. New geometry/click assertions cover 320x568, 393x852, 430x932 and 639x700; final-root reachability, continuation visibility, no horizontal overflow, basket removal and tablet fallback. The initial standalone typecheck ran before shared packages were built and failed on missing api-client output; after the normal shared build it passed. No dependency versions changed.

Browser evidence uses synthetic loopback-only DTOs, not real payments or production data. Physical-device Safari and human visual acceptance remain unverified. Git publication and localhost release are recorded separately after completion.
