# Phase 29 — Admin Route-level Code Splitting

Status: implemented.

## Problem

The Admin production bundle had grown to 512.42 kB minified (138.46 kB gzip), crossing Vite's 500 kB chunk warning. Independent operational workspaces were statically imported into the initial Admin entry even when the user never visited those routes.

## Decision

- Keep authentication, shell, core catalog flows and overview dashboard in the initial Admin bundle.
- Load independent Admin workspaces with React.lazy and Suspense at route entry.
- Split NotificationBell from NotificationCenter so the globally visible bell does not pull the full notification workspace into the entry bundle.
- Add a build-time entry bundle performance budget of 450 KiB.

Lazy route boundaries include merchandising editors, DaroTime, Orders, Customer 360, Notification Center, Import/Export, SEO, Inventory Ledger, Pricing and Audit Log.

## Result

- Before: 512.42 kB minified / 138.46 kB gzip initial JS.
- After: 393.74 kB minified / 116.52 kB gzip initial JS.
- Minified entry reduction: approximately 23%.
- Gzip entry reduction: approximately 16%.
- Largest route chunk: Product Collections, approximately 25.31 kB minified.
- Vite's >500 kB warning is eliminated.
- Build now fails if the Admin entry exceeds 450 KiB.

No API, persistence, permission or business behavior changes are introduced by this phase.

## Validation

- Admin typecheck: pass.
- Changed-file ESLint: pass.
- Admin unit tests: 5/5 pass.
- Admin production build: pass.
- Entry bundle budget: 384.5 KiB / 450 KiB.
- Integration regression suite: 8/8 pass.
- Full Admin lint still reports 20 pre-existing errors in untouched Phase 19–28 files; they are outside this performance-only phase and should be cleaned separately.
