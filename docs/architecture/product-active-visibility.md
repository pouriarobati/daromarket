# Product Active Visibility

## Status

Accepted — 2026-10-02

## Context

### Previous decision

Product lifecycle exposed `draft / published / unpublished / archived` semantics and an Admin
"publish readiness" workflow. Publication could be blocked by missing commercial or content data.

### Reason for change

Catalog operators need one explicit business control for Storefront visibility. Publication readiness and
published/unpublished states duplicated operational intent, made Product creation harder to understand,
and coupled discovery visibility to unrelated commercial completeness checks.

## Decision

1. `product.active` is the Product visibility authority.
2. Interactive Product Create defaults `active=true`; List, Create and Edit expose an Active/Inactive
   control.
3. `active=false` removes the Product from Product routes, PLP/Brand listings, Search projections,
   sitemap eligibility and other Storefront discovery surfaces.
4. Product publish/readiness/unpublish Admin endpoints and UI are removed.
5. Archive remains an administrative lifecycle operation and always forces `active=false`.
6. Missing price, inventory or media does not implicitly deactivate a Product. Those facts affect
   commercial presentation, cart eligibility and data-health reporting instead.
7. Storefront purchase eligibility is determined by `product.active`, enabled SKU status, a valid current
   selling price and sufficient available inventory. The legacy `sale_eligibility_status` field is not a
   Storefront visibility or Cart gate and is not surfaced as an operator workflow.
8. An active Product must have a canonical active Product route. Writers that cannot establish that
   invariant atomically (the current CSV import format has no route/slug column) create Products inactive
   until an operator assigns a route and activates them.
9. Home Template / Merchandising draft, preview, scheduling and publication semantics are unaffected;
   they are a separate content revision workflow.

## Consequences

- Operators get a single, predictable visibility toggle.
- Incomplete but intentionally visible Products can be discovered without a hidden readiness gate.
- Cart safety is enforced by Product activity, SKU status, current pricing and available inventory. Any
  future regulated-sale policy must be modeled explicitly rather than reusing legacy sale eligibility.
- Data-health dashboards become important because visibility is no longer a proxy for completeness.
- Batch import is conservative until the import contract is extended to carry a canonical Product slug
  or atomically reserve a route.

## Alternatives considered

### Keep publish readiness

Rejected because it preserves duplicated Product visibility state and conflicts with the requested
operator model.

### Hide Products whenever price/media/inventory is incomplete

Rejected because it creates hidden secondary visibility gates. Commercial incompleteness is represented
explicitly in the offer/cart state instead.

### Auto-generate routes in every low-level Product writer

Deferred. Interactive onboarding already owns route creation, but generic CSV import has no slug/path
contract and collision policy. Extending the import contract is preferable to silently inventing URLs.
