# Phase 06D validation

Date: 2026-09-19. **Phase 06D: PASS / Complete after PR review corrections. Phase 06E readiness: PASS for a separately authorized PLP phase.** This is targeted Product Discovery acceptance, not production deployment, historical pixel approval or full WCAG certification. Authority: Phase 06D.0 business closure plus the separately approved Phase 06D implementation request.

Baseline: `0465de8f5956e6d64e7af09a24ea7ff3a3e57fe1`; implementation branch `phase/06d-product-discovery`, PR #1. The initial 06D commit/push and push/PR CI runs preceded this correction review; no deployment or merge to `main` is included here. [Implementation](../implementation/phase-06d-product-discovery.md) records the resulting boundaries.

## Evidence and reproduction

Use repository-pinned Node 24.21.0 and existing pnpm/tooling. No install or dependency update is required.

```text
pnpm --filter @daromarket/storefront lint
pnpm --filter @daromarket/storefront typecheck
pnpm --filter @daromarket/storefront test
pnpm --filter @daromarket/storefront build
node scripts/foundation/test-storefront-product-discovery.mjs --channel=chrome
node scripts/foundation/test-storefront-shell.mjs --channel=chrome
node scripts/foundation/boundaries.mjs
python scripts/validate-phase06d.py
git diff --check
git diff --name-only -- package.json pnpm-lock.yaml pnpm-workspace.yaml apps/*/package.json packages/*/package.json
git status --short
```

Scoped Prettier write/check was run only on changed 06D source, tests, tooling and documentation. Browser artifacts are ignored under `test-results/phase-06d`.

## Git / Baseline

**PASS.** Baseline and scoped paths are confirmed. The reusable Phase 06D validator no longer requires the ephemeral development branch name, so it can validate the corrected commit on the feature branch, detached checkout and post-merge `main` snapshot.

## Money Presentation Boundary

**PASS.** Storefront-local `money.ts` consumes generated Money types and uses bigint/string arithmetic. No backend Pricing import, new workspace, floating-point money conversion or duplicated rounding policy exists.

## Exact IRR → Toman Tests

**PASS.** Tests cover `12350 IRR -> ۱٬۲۳۵`, generic `1234 IRR -> ۱۲۳٫۴` without rounding, a value beyond Number safety, generic zero, repeated formatting without mutation, invalid tuple/range and invalid zero/nonquantized sellable values. Runtime JSON with null/primitive Money, numeric `minor`, or more than 38 decimal digits is rejected before field-dependent parsing/regex/BigInt conversion, preventing raw TypeErrors and oversized integer allocation; ProductCard preserves the safe unavailable-price diagnostic fallback.

## ProductCard

**PASS.** One canonical ProductCard consumes the generated listing DTO. The unvalidated root item itself is record-checked before any identity field access; null/primitive items fail with the controlled `invalid-identity` diagnostic and request correlation instead of a raw TypeError. Required identity is validated; optional fields collapse safely. Request correlation is supplied separately as presentation/observability context and is not added to the commerce DTO. No speculative card variant or frontend commercial model was introduced.

## Media

**PASS.** Unit tests cover ready media, null missing-media fallback and malformed non-null media. Missing/non-array derivative collections, null derivative entries, whitespace/control/comma-bearing, relative or non-HTTP(S) derivative URLs, fractional/unsafe/out-of-profile dimensions and primitive media values are rejected before iteration. A manifest containing any zero/negative dimension alongside otherwise valid derivatives also emits `invalid-media` and uses the stable placeholder for the whole card image rather than partially salvaging the manifest. Browser evidence proves valid fixture media decodes; an intentionally failed network image retains square geometry and the named Product destination. At 320px/DPR=2, the one-column `sizes` contract selects a 640w candidate through both the WebP `<source srcSet>` path and the same-MIME non-WebP `<img srcSet>` fallback path. The compact two-column threshold is 21rem/336px, derived from two 9rem tracks plus the 1rem grid gap inside the canonical two 1rem container gutters. Dedicated DPR=2 evidence confirms 320/321/335px remain one-column and select 640w after accounting for container/card insets, while 336/344/351/390/416px use two columns and select 320w candidates instead of over-fetching. Descending `min-width` hints still align with grid inclusivity, with 768/1024px DPR=2 selecting 640w candidates. The final source-size hint is capped at 12.5rem for the 80rem five-column container; 1920px/DPR=2 evidence also stays on 640w rather than over-fetching 960/1280w assets. No carousel, hover alternate, zoom or client image switching exists.

## Brand

**PASS.** Present Brand renders before the visually dominant title; schema-null Brand omits cleanly. Malformed non-null Brand values omit the row and emit a safe diagnostic. No manufacturer/supplier/category substitution is used.

## Price

**PASS.** Valid base-sellable price renders in Toman with explicit `قیمت پایه` only when the current offer contract is `priceBasis=base_sellable`, `taxStatus=not_calculated`, `consumerPayable=null` and `purchasable=false`. `selling=null` is the normal unavailable-price state; malformed offer shape, falsey non-null selling (`0`, `false`, empty string), or invalid/zero/nonquantized Money suppresses price, renders `قیمت در دسترس نیست` and emits a safe structured diagnostic. ProductCard never falls back to public IRR.

## Comparison Price

**PASS.** Comparison appears only when independently valid and strictly greater than valid selling. `comparison=null` is the only absent comparison state; falsey non-null, lower and malformed comparison values are suppressed without hiding valid selling and emit safe pricing-consistency diagnostics. Equal comparison remains the normal non-diagnostic suppression case. No discount, sale, savings, percentage, prior-price or promotional claim is inferred.

## Availability

**PASS.** `available`, `unavailable`, `unknown` and null-offer behavior match the approved Persian labels. Malformed non-null availability falls back to unknown and emits a safe diagnostic. Sale eligibility accepts only the four generated states; missing/unknown runtime values keep the conservative restriction and emit `invalid-sale-eligibility`. Availability remains visible when price is absent/invalid.

## Zero Stock

**PASS.** Unavailable Products remain in the list with canonical links and independently valid price. No local hiding, dimming, reordering or alternate-offer selection occurs.

## Product Link

**PASS.** One crawlable root-relative Product anchor contains image/identity and uses the supplied DTO path. Essential blank/unsafe identity fails rather than fabricating a slug or destination. Protocol-relative, backslash/control-character and URL-parser cross-origin forms are rejected before the anchor is rendered.

## Deferred Badge Enforcement

**PASS.** No Discount, New, Bestseller, Popular, Featured, Recommended, Special Offer, Campaign, Exclusive, urgency or medical badge/claim is rendered or reserved.

## Server / Client Boundary

**PASS.** No new `use client` directive, hook or hydration boundary. ProductCard and Money presentation are pure server-compatible code; interaction is ordinary anchor/CSS/platform behavior.

## Design System Reuse

**PASS.** ProductCard CSS uses existing semantic spacing, typography, surface, text, border and radius tokens and inherits the canonical global focus treatment. The local ProductCard focus override that referenced undefined `--focus-ring-width` / `--focus-ring-offset` tokens was removed; no parallel focus token system remains. No local raw palette or parallel token system was added. Browser review also caught and removed an initially referenced nonexistent surface token before acceptance.

## Responsive

**PASS for scoped automation.** Browser checks at 320, 390, 767, 768, 1023, 1024, 1279, 1280 and 1440 CSS px validate 1/2/3/4/5-column behavior, both sides of 48/64/80rem, square media geometry, >=44px Product destinations and no horizontal overflow. Dedicated DPR=2 checks prove the compact transition itself: 335px remains one-column/640w; 336/344/351/390/416px are two-column/320w; 768/1024px retain breakpoint-aligned 640w selection. At 320px plus 200% text/increased spacing the layout reflows to one column, and a valid near-`numeric(38,0)` sellable amount wraps across line boxes inside the price container without digit truncation or horizontal overflow.

## RTL

**PASS.** Existing `lang=fa` / `dir=rtl`, logical CSS, DOM order, Persian/Latin/ZWNJ wrapping and `bdi` money isolation remain intact. Browser geometry shows no directional overflow or reversed content.

## Accessibility

**PASS for scoped automated acceptance.** Semantic list/listitem/article/h2 structure, one named Product link, no nested controls, independent labelled price/status, canonical keyboard focus with a computed 3px outline and 2px offset in normal colors, forced-colors outline preservation, 44px destination, no color-only availability and accessibility-tree reading order pass. Rendered ProductCard text contrast minimum is **7.58:1**.

Manual limits remain: no real screen-reader walkthrough, physical-device review, cross-engine pass or actual browser-chrome 400% zoom. These are not represented as completed WCAG certification.

## SEO

**PASS.** Product title and supplied PDP anchors are present in server-rendered HTML and remain usable without JavaScript. No ProductCard-owned canonical, fake Offer/review schema, JS-only navigation or URL construction policy was added. Page-owned metadata/JSON-LD/status handling remains outside the card.

## Category Integration

**PASS.** Current `CategoryPage.items` drives the canonical card directly. The catch-all route reads the final API response through existing `client.request`, preserves the body and propagates its `X-Request-Id` header to CategoryContent/ProductCard for diagnostics. Tests/browser fixture preserve received order, exact DTO facts, total and supplied paths; there is no alternate mock production pipeline or per-card data request.

## Pagination Preservation

**PASS.** Existing previous/next construction and `pageInfo` ownership remain unchanged. Category regression and browser accessibility tree retain the real next-page anchor.

## Phase 05 Behavior Preservation

**PASS within the authorized scope.** ProductContent/PDP renderer is byte-preserved from the 06D baseline. The catch-all route now uses the existing successful-response `client.request` form for the final Product/Category read solely to retain `X-Request-Id`; endpoint, response body, status/error handling and PDP rendering remain unchanged. Existing Shell browser regression passes across 13 viewports. API/backend/domain/database behavior is unchanged.

## Dependency Discipline

**PASS. No new dependencies.** Package manifests, workspace configuration and lockfile have no diff from baseline. Existing React/Next/TypeScript/Playwright tooling is reused.

## Storefront Lint

**PASS.** Affected Storefront lint completed without errors.

## Storefront Typecheck

**PASS.** Strict TypeScript and Next route type generation completed without errors.

## Targeted Tests

**PASS.** Storefront Node tests: **20 passed, 0 failed, 0 skipped**. Product Discovery tests cover Money, Brand, media/fallback including mixed valid+invalid dimensions, selling/comparison edge cases, all approved availability states, zero stock, restrictions, safe request-correlated diagnostics, unsupported semantics, invalid identity, and malformed Category list items before key access.

## Browser Validation

**PASS.** Dedicated Product Discovery harness uses Playwright 1.63.0 with installed Chrome **153.0.8010.48**, production CSS and generated DTO fixtures. Nine viewport/boundary checks plus 320px/DPR=2 one-column source selection, the 335/336px compact-column boundary, 344/351/390/416px DPR=2 compact 320w selection, 768/1024px DPR=2 breakpoint 640w selection and a 1920px/DPR=2 wide-screen cap check, successful/failed media, no-JS facts/links, canonical normal/forced-colors keyboard focus, 200% text reflow, very-large-money wrapping and contrast all pass. Local screenshots are review candidates only.

Existing Phase 06C shell browser harness was rerun as a regression check and passes 13 viewports. No browser error was observed.

## Production Build

**PASS.** Next 16.3.5 production build succeeds with the unchanged route set `/`, `/_not-found`, `/[...segments]`, `/foundation`.

## Founder Review

**PASS — structured implementation self-review, not a new stakeholder sign-off.** The card is useful for Product identification/discovery, keeps scope narrow, exposes truthful price/availability and promises no unsupported purchase/merchandising capability.

## Technology Review

**PASS — source/diff/test review.** Domain ownership remains server-side; Money presentation is centralized; no new client boundary/dependency/API exists; ranking/offer selection is not duplicated. Review found and corrected comparison-isolation, compact-grid and missing-token defects before acceptance. PR review additionally corrected reusable-validator branch coupling, narrow responsive-image sizing, silent response-contract violations, non-WebP responsive fallback sizing, unsupported tax-status acceptance, browser-normalized unsafe path forms, numeric-JSON Money coercion, very-large-money reflow, wide-screen responsive-image over-fetch, malformed derivative-list iteration, whitespace-only derivative URLs, falsey non-null nullable payload handling, responsive-image breakpoint inclusivity, the exact 21rem compact two-column threshold, unknown sale-eligibility diagnostics, fractional/non-positive media dimensions, missing request correlation, the undefined local focus-token override and compact two-column image over-fetch.

## Marketing / SEO Review

**PASS — structured self-review.** Product identity and canonical destinations remain crawlable; zero-stock Products remain discoverable; no unsupported demand, discount, rating, clinical or merchandising claim exists.

## Sales / Commercial Review

**PASS — structured self-review.** Selling/comparison remain Pricing-owned exact facts, availability remains Inventory-owned, comparison is not misrepresented as discount, and no fake purchasing capability appears.

## Phase 06E Readiness

**PASS.** Canonical ProductCard, exact Toman boundary and bounded category integration are reusable inputs for separately authorized final PLP work. Phase 06E still owns PLP hierarchy plus any enabled sort/filter/facet/query/indexability behavior. Do not start automatically.

## Intentionally Skipped

No clean install, database migration/integration suite, Admin suite, Media storage/S3 integration, worker/Outbox, Cart, Checkout, Payment, full platform E2E, unrelated security audit or performance benchmark. No changed owner or cross-system failure justified those suites.

## Technical Debt / Limitations

Final visual screenshots are reviewed implementation candidates, not recovered/approved pixel baselines. Licensed final font/logo assets remain separate project limitations. Manual AT/physical-device/cross-engine/400% zoom review remains unexecuted. Public Search, final PLP filters/sort/facets, Cart/customer capabilities and merchandising semantics remain separate gates.

## Files Created / Updated

New Product Discovery source/tests/tooling include the app-local Money boundary, canonical ProductCard/styles, targeted fixture/tests, browser harness, this validation report, implementation record and dedicated offline validator. Existing CategoryContent, the catch-all route's successful-response header access, root style import, Storefront test compiler compatibility and affected regression tests are updated; API contracts and api-client implementation remain unchanged. Current status/handoff documentation is updated; historical phase evidence remains preserved.

## Violations Check

**PASS.** No final PLP, filters/sort, Search, Homepage, Cart, Add to Cart, Checkout, Payment, Wishlist, recommendations, Bestseller, Popular, Featured, New, promotional discount semantics, frontend-owned ranking, duplicated Pricing authority, duplicated Inventory authority, public ProductCard IRR fallback, unnecessary clientification, unnecessary dependency or unrelated backend/full-platform suite.

This correction is tracked in PR #1. Merge remains externally gated on the corrected commit's PR CI/review; this repository validation record claims no deployment or merge. Next phase after explicit authorization: **06E — Production PLP**.
