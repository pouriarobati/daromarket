# Owner-approved Admin Sidebar: right-docked RTL — 2026-10-15

Status: Implementation verified with authenticated browser QA; visual baseline sign-off still open.

## Previous decision and supersession

- Previous: October 11 layout guidance and commit `e9e604d` placed Admin sidebar at the **left**, with a left-docked mobile drawer. The October 15 screenshot golden set did not reliably reflect newer layout and typography.
- Updated owner decision: `docs/product/checkout-admin-mobile-security-fixes-2026-10-15.md` (commit `785abce`) explicitly supersedes this with a **right** Admin sidebar and matching RTL mobile drawer.
- Change reason: Latest owner decision must take priority over earlier council/implementation decisions; leaving the left-sidebar assertions would incorrectly protect superseded UI behavior.

## Implementation

- Desktop: sidebar fixed at the right edge; content workspace offsets from the right by the sidebar width. Navy theme shadow shifts to the content side.
- Tablet/mobile (≤980px): closed drawer translates fully offscreen to the right, with `visibility: hidden` and pointer-events disabled so invisible navigation cannot be tabbed to. Open drawer moves onto screen from the right and backdrop is exposed on the left.
- Focus and scroll: opening the mobile drawer locks the background document and places keyboard focus inside navigation; Escape closes the drawer, restores background scrolling, and returns focus to the trigger; Tab and Shift+Tab wrap inside the drawer.
- Domain navigation, list/table content, RBAC, API routes, database tables and Storefront are unchanged.

## Evidence, test gates and follow-up

- Authenticated Admin QA includes desktop right-edge geometry, workspace clearance, drawer open/close, backdrop, Escape, focus restoration, keyboard containment and the narrow 320px operational table checks, with alternate local QA ports to avoid interfering with a running app.
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` are checked in the isolated Worktree.
- Authenticated QA **PASS** (right-docked desktop, drawer including Escape/focus trap and backdrop on mobile and 320px compact). Format, Lint, Typecheck and Unit Tests **PASS**.
- `node scripts/admin-quality.mjs --visual-audit` inspected **20 screenshots**. It intentionally exits nonzero: 20 baseline files are changed or absent. Desktop Dashboard diagnostic difference decreased from 42.32% when it was incorrectly left-docked to 6.43% after right-docking, confirming alignment with the earlier right-docked image. This **does not** constitute final golden approval. Do not run `--update-baselines` without design review.
- Private local evidence (report plus representative desktop/mobile screenshots): `D:\\daromarket-audit-reports\\2026-10-15\\admin-sidebar-right-final`. The files are outside Git and are retained before worktree removal.
- No Production, WordPress, real provider or payment requests were made. DM-FIX-01 functional layout is a separate gate from DM-FIX-02 final Admin design approval.

Trade-off: the changed orientation invalidates the previous baseline images; this is an expected visual-review blocker, not an authorization for automated golden replacement.
