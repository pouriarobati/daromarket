# Phase 40 — Admin UX / Visual QA

Status: implemented.

## Scope

- Preserve RTL-first Admin behavior on desktop and mobile.
- Make operational statuses human-readable in Persian.
- Replace blocking browser prompts in Order operations with accessible inline forms.
- Require explicit confirmation for cancellation/refund actions.
- Improve mobile navigation semantics: Escape closes drawer, route changes close drawer, and menu exposes ARIA state.
- Add a keyboard skip-link without overlapping the mobile menu trigger.
- Restore direct/deep-link routing for post-Phase-20 Admin workspaces.

## Bugs found and fixed

1. Direct navigation to Inventory, Pricing, Orders, Customers, Payments, Shipping, SEO, Audit, Notifications and Import/Export returned the router 404 because main.tsx had not been updated with newer CommerceApp routes.
2. The focused skip-link overlapped the mobile menu trigger and intercepted pointer events.
3. Order transition/cancel flows relied on window.prompt, with poor keyboard, validation and audit-context UX.
4. Several operational statuses were exposed as raw English enum values.

## Validation

- Admin ESLint: pass.
- Admin TypeScript typecheck: pass.
- Admin production build: pass.
- Entry bundle remains below the 450 KiB budget.
- Browser QA with installed Chrome 153: pass.
- Desktop direct navigation checked across core catalog, merchandising, pricing, inventory, orders, customers, payments, shipping, SEO, audit, notifications and import/export routes.
- Mobile 390×844 checks: no horizontal overflow on core operational routes.
- Skip-link and mobile drawer Escape behavior: pass.
- Browser page errors: none.

The pinned Playwright Chromium download is currently blocked by the CDN with a regional HTTP 403, so local browser QA explicitly used the installed system Chrome. The committed E2E policy is unchanged.
