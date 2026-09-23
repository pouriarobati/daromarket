# Phase 10 Home Brand Discovery

Status: **Complete (PASS) for the supported Homepage Brand-discovery subset.**

## Decision and scope

Phase 06G intentionally limited Home discovery to Categories because Brand destination pages were not executable yet. Phase 09 closed that dependency by implementing the normative Brand PLP.

Post-09 prioritization therefore selected the smallest safe follow-up: expose already-approved `NavigationView.brands` on Home, using only API-supplied Brand identity and paths.

Delivered scope:

- one semantic Brand section with H2 `برندها`;
- every API-supplied Brand rendered in source order;
- native crawlable links using the supplied Brand path;
- the same responsive grid/token system already used by Category discovery;
- omission of the entire Brand module when the navigation aggregate contains zero Brands.

No Home merchandising, ranking, logo, campaign, medical/trust copy or Product collection is introduced.

## Data and UX contract

`storefront.navigation` remains the only Home discovery authority. Storefront does not query Brand/Product owners independently and does not sort, slice, rank or synthesize Brand URLs.

Category and Brand discovery remain independent. An empty Category set still renders the approved Category empty state while valid Brand discovery remains available. An empty Brand set removes only the Brand module; it does not fabricate an empty Brand message or dead control.

Both grids reuse `.ui-grid` and the existing control-size tokens. At the validated widths they follow the established 1/2/3/4/5 column layout and keep at least 44px target height.

Brand navigation works without client JavaScript because the output is server-rendered native anchors.

## SEO and accessibility

Home Brand links are ordinary internal links to canonical routed Brand pages. No new canonical, robots, sitemap or metadata policy is introduced in this phase.

The page retains one H1. Brand discovery uses a section H2, named native navigation and semantic list markup. No interactive widget or client hydration boundary is added.

## Explicit exclusions

- Brand logos/media not present in `NavigationView`;
- featured/sponsored/priority Brand ranking;
- Brand facets or filters;
- campaign/value proposition modules;
- Product collections, bestseller/newest semantics or recommendations;
- Home SEO/composition DTO expansion;
- Cart/Checkout/Account/Admin changes;
- API, database, migration or dependency changes.

## Validation summary

Storefront lint/typecheck pass and **41/41** Storefront Node tests pass. Production build passes.

The Chrome 153 Shell/Home browser suite validates API order, real hrefs, five-width reflow for both Category and Brand grids, no horizontal overflow, 44px targets, No-JS Brand navigation and 320px/200% text reflow.

See [Phase 10 validation](../testing/phase-10-validation.md).
