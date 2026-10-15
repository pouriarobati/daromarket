# Admin mobile operational tables — 2026-10-15

**Scope:** `/operations/jobs` and `/catalog/products`. Browser-observed mobile regression fix; no backend/API/data model or production changes.

## Observed issue

On 390 px screenshots in the 2026-10-15 Admin visual audit:

- Job Operations used a desktop-width table (global min-width 880px). On mobile the Consumer and Status columns were visible, but values and status badges were visibly clipped at the horizontal edge; attempts, last error and dead-letter recovery actions required an undiscoverable horizontal swipe.
- Products likewise exposed only part of a wide table, with the **Edit/View action hidden offscreen** and no mobile affordance identifying the horizontal-scroll area.
- The increased 25-row full-page screenshot height was due in part to live fixture rows; height by itself is not proof of a rendering regression.

## Fix

Both tables retain the original data model, API paging, filter controls, selection, Active toggle, RBAC, versioned writes and desktop table layout. On screens below 640 px only:

- Existing semantic `<table>` rows are visually reformatted into vertically stacked operational cards with a visually preserved table header for assistive technology.
- The fields are labeled in the card view; Consumer Code / UUID are readable, localized status chips and details remain visible without a horizontal swipe.
- The Product View/Edit link and conditional Dead Letter recovery button are exposed at first glance with 44px minimum target height.
- The underlying authorizing actions remain **server-owned**. The change does not broaden access or bypass permissions.
- The Admin QA script supports explicit alternative _local-only_ ports to avoid disrupting an already-running local Admin/API instance.
- Authenticated browser QA now asserts actual cell bounding rectangles and action visibility on **390 px and 320 px**. Desktop also remains part of the same QA command.

## Verification and limits

- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`: PASS during the worktree check.
- Authenticated Admin route/accessibility QA with fresh local ports and seeded isolated PostgreSQL: **PASS** at 1440 px desktop, 390 px mobile, and 320 px compact viewports. The compact run targeted Jobs and Products and verified all row cells and action targets remain visible without horizontal overflow.
- Current visual screenshots of Jobs and Products were inspected against the October 15 prior capture and retained **outside the worktree** at `D:\daromarket-audit-reports\2026-10-15\admin-ops-mobile-after`. These contain local test data and should stay private.
- The **strict visual golden baseline remains UNAPPROVED / FAIL**, since the existing goldens predate approved Admin redesign. This patch must not update approved goldens automatically.
- Trade-off: 25 operations shown as cards result in longer full-page mobile views; filtering and cursor pagination remain unchanged. A future task may evaluate a user-configurable page size without weakening API paging or hiding rows.

No Production/WordPress changes were performed. This is not PSP, shipping-provider, or WooCommerce cutover approval.
