# UX / AX review — Wave 1 execution (2026-10-11)

Status: **Implementation in a dedicated integration branch; release gated by verification.**

## Scope and evidence

This bounded work follows the multi-disciplinary Storefront/Admin UX review on 2026-10-11. It is not a replacement for the existing canonical design system or domain/commerce contracts.

- **Confirmed in source:** The Storefront shell owns `<main id="main-content">`; BlogListing and ArticlePage previously rendered an additional nested `<main>`. Homepage rendered section headings but no `h1` when served from the home template.
- **Observed in local browser:** A search yielding one result at 390 CSS px rendered an oversized full-width ProductCard; the grid used `auto-fit`. On widths above 48rem, the existing explicit multi-column rules already fix grid density.
- **Confirmed from Git before change:** Vector brand assets and the Footer trust-link treatment were already tracked in `main`; they were preserved, not re-created.
- **Observed in unauthenticated Admin:** Shipping/Shipments routes correctly show the login screen. Authenticated operational UX and actual publication behaviors are not claimed validated in this wave.
- **Environment qualification:** A locally empty Homepage is not proof that the rendering service is broken. Data migration/publication readiness needs separate verification.

## Changes and acceptance

| ID    | Decision                                                                                                                                                                             | Acceptance / automated evidence                                                                                                                    |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| UX-06 | Give Homepage a semantically meaningful, screen-reader-visible `h1` without changing its approved composition.                                                                       | Exactly one `h1` in Home render, both populated and empty sections; no fabricated merchandising content.                                           |
| UX-10 | Keep the sole `main` landmark in StorefrontShell; the blog components render ordinary containers.                                                                                    | SSR tests for BlogListing and ArticlePage assert no nested main, while preserving their `h1`.                                                      |
| UX-07 | Change the responsive auto-layout to `auto-fill` for the compact ProductCard grid.                                                                                                   | A single result no longer expands to fill the available track; preserve the one-column <=21rem fallback and desktop 3/4/5-column contracts.        |
| UX-02 | Warn in Admin Home Template before publication about active sections lacking configured resource references; prevent publishing/scheduling a zero-active-section draft from this UI. | Pure-policy tests: zero enabled, missing references, populated and dynamic-source cases. Server-side publication validation remains authoritative. |

## Decisions preserved

- Current five-position RTL mobile navigation, small vector emblem, shared cart quantity and 44px action targets remain unchanged.
- Comparison prices remain absent from ProductCards. IRR is still the canonical source amount and Toman the localized display.
- Existing Quick PDP visual target and compact AddToCart implementation are not modified by this slice.
- Admin HomeTemplate optimistic assumptions never override server-side source/status validation.
- The additional source-readiness warnings are advisory, not claims of source availability; enabled-section count is a separate UI gate.

## Deferred / explicit gates

1. UX-01 asset registration and UX-09 footer broken-seal remediation are already present in the current `main`. Revalidate in final release smoke.
2. UX-03/05 Checkout, delivery, cart synchronization and payment E2E require a controlled, non-production provider environment and genuine UI flows.
3. UX-04 bottom navigation vs sheet/safe-area interactions have recent shared scroll-lock fixes; verify on actual devices after merge.
4. UX-08 Quick PDP comparison to approved Figma/image target requires a separate visual approval and mobile visual-regression pass.
5. Admin operations beyond the unauthenticated login view require an authorized staff session.
6. Full homepage merchandising requires populated, approved Home Template sources; never auto-publish incomplete content to resolve an empty development page.

## Validation checklist

- Storefront and Admin unit/typecheck/lint/build gates.
- SSR landmark assertions and one-result responsive grid smoke at 320/375/390px.
- No horizontal overflow at small viewport; retain desktop multi-column grid.
- Accessible label/focus/recovery behavior on Home Template publish controls.
- Final verify `main` and actual provider/media behavior after controlled deployment.

## Post-merge isolated runtime verification

The existing local `localhost:3000` process runs a pre-merge compiled Storefront snapshot. It was left untouched to avoid interrupting other local project work. A separate built renderer was started using the project's local environment at `localhost:3010` and checked at 390px and 1440px: Homepage H1, Blog's single main landmark, and the compact single-result ProductCard were all confirmed, with no horizontal overflow.

The smoke check identified an additional accessibility issue: CartPage returned a loading or error panel without its H1 while Cart data was still unresolved. The subsequent bounded follow-up extracts a shared CartHeading and renders it in loading/error as well as loaded states, without duplicating the H1 in any rendered state. SSR regression coverage and Storefront test gates are required for this follow-up.
