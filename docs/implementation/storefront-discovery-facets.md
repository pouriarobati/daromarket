# Storefront Discovery Facet Expansion

Date: 2026-10-05

Status: **Implemented for SF-BL-029**.

## Scope

The Storefront discovery contract now supports evidence-backed commerce facets beyond Brand filtering without moving filtering authority into the browser.

Implemented facets:

- **Availability:** authoritative in-stock result counts and an in-stock-only selection.
- **Price:** authoritative minimum/maximum IRR bounds plus selected minimum/maximum price constraints.
- **Brand:** existing Brand facet semantics remain supported where the route permits them.

## Architecture

Facet state is parsed and validated at the Storefront/API boundary, applied server-side before pagination, and returned with authoritative counts/ranges. Category, Brand and Search surfaces compose the same commerce-facet contract while preserving their route-specific semantics.

Prices remain canonical IRR in persisted/domain/API boundaries. Storefront controls present Toman values only at the presentation boundary.

## URL and SEO rules

- Facet state is represented by bounded explicit query parameters.
- Pagination links preserve active facet state deterministically.
- Changing a facet resets page state rather than preserving an invalid later page.
- Faceted parameter states remain non-indexable unless separately approved; canonical route ownership remains server-authoritative.
- Unsupported/invalid facet values fail closed instead of being silently coerced into a different query.

## UX / AX

- Mobile and desktop discovery surfaces use the same authoritative facet state.
- Selected filters remain visible and removable.
- Empty filtered results retain recovery controls.
- Facet controls use native form/input semantics and existing Storefront touch-target/focus rules.
- Brand pages do not expose a redundant Brand facet for the Brand already defining the route.

## Validation

- API typecheck: PASS.
- API unit tests: **31/31 PASS**.
- Storefront lint/typecheck: PASS.
- Storefront tests: **72/72 PASS**.
- `git diff --check`: PASS.
- A repository-wide API lint run currently reports the pre-existing unrelated `feature-flags/application.ts` unnecessary type assertion; SF-BL-029 does not modify that file.
- Database-backed integration coverage is included in `apps/api/src/test/integration/discovery-facets.test.ts`; execution remains dependent on the project integration database being available.

## Result

SF-BL-029 is ready to merge. The discovery system now has bounded server-authoritative availability and price facets while retaining deterministic URL composition and explicit SEO ownership.
