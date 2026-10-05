# SEO Health Dashboard

Date: 2026-10-05

Status: **Implemented for SF-BL-037**.

## Decision

SEO Health is a read-only operational diagnosis surface over Daromarket-owned SEO and routing facts. It does not report or infer search-engine ranking, traffic, impressions, clicks, keyword position, or any other external metric without an authoritative external source.

The dashboard is embedded in the existing Admin SEO Control Center instead of creating a second SEO ownership surface.

## Authoritative inputs

The health read model uses:

- `route_claim` for route ownership, path, lifecycle and redirect target.
- `seo_metadata` for title, description and indexability.
- Product, Category and Brand lifecycle state for public-owner eligibility.
- Redirect target route state.
- The same owner/indexability eligibility rules that determine current sitemap membership.

The current data model supports self-canonical routes only. The dashboard therefore does not invent alternate-canonical mismatch rules that cannot exist in the authoritative schema.

## Bounded issue codes

- `missing_metadata`: an entity route has no SEO metadata record.
- `missing_title`: an active entity route has no explicit SEO title.
- `missing_description`: an active entity route has no explicit SEO description.
- `indexability_visibility_mismatch`: an active route is marked indexable while its owner is not currently active/public.
- `orphan_owner_route`: an active entity route points to an owner that is not currently active/public.
- `redirect_chain`: an active redirect targets another redirect instead of the final entity route.
- `redirect_target_inactive`: an active redirect targets a non-active route.
- `sitemap_excluded_indexable`: metadata says indexable but authoritative sitemap eligibility excludes the route.
- `migration_path_mismatch`: an entity route does not match the canonical path namespace for its owner kind.

Foreign-key and route-claim constraints already prevent a stored entity route from referring to a physically missing Product, Category or Brand. The health rule therefore reports lifecycle/publication orphaning rather than fabricating an impossible missing-FK state.

## API

`GET /api/v1/admin/seo/health`

Capability: `seo.read`.

Supported bounded filters:

- `q`: route-path search.
- `kind`: all, product, category, brand or redirect.
- `issue`: one of the approved health issue codes.
- `limit` and signed cursor pagination.

The response contains global issue counts, the matching route rows, issue codes, owner/target state needed for diagnosis and pagination metadata. The endpoint is read-only.

## Admin

The existing `/seo` Admin route now includes an SEO Health Dashboard before the editable route/metadata control surface.

Operators can:

- see aggregate health counts,
- filter by URL, route kind and issue,
- inspect the exact bounded issues for each route,
- drill into the owning Product, Category or Brand editor,
- move directly from a health finding into the existing SEO route/metadata workflow.

No automatic mutation, redirect rewrite, metadata generation or destructive repair is performed.

## Validation

Completed validation for this slice:

- API contract generation/build: PASS.
- API lint/typecheck: PASS.
- API unit suite: 44/44 PASS, including read-only capability and bounded health-contract coverage.
- Dedicated PostgreSQL integration for SEO health projection/filtering: PASS.
- Admin lint/typecheck and 9/9 tests: PASS.
- Admin production build: PASS; entry bundle 394.1 KiB against the 450 KiB budget.
- Repository integrity, contract drift and Git diff checks are part of the final pre-merge gate.

The broader repository integration command remains affected by two already documented unrelated failures: the discovery-facets fixture lacks UPDATE permission on `price_period`, and the Product Slice staff MFA integration returns HTTP 500 before reaching SEO assertions. The SEO health integration is independently executed against the real test PostgreSQL database and passes.
