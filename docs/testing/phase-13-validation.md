# Phase 13 Validation

Status: **PASS for the evidence-bound SEO migration/redirect-map preparation subset.**

Baseline: `3b69daf` (completed Phase 12 Brand facet/filter).

## Redirect register evidence

Executed:

```text
python scripts/generate-phase13-redirect-map.py
python scripts/validate-phase13.py
```

The generated register contains exactly **89** rows, matching the preserved Phase 01 inventory one-for-one by evidence ID and normalized source URL.

Disposition counts are deterministic: 23 functional mapping deferred, 17 legacy sitemap retirement deferred, 17 owner-path identity mapping required, 11 content mapping deferred, 7 utility mapping deferred, 4 preserve exact, 3 ingress redirect preserve, 2 path-normalization preserve, 2 variant-query mapping required, 1 application permanent redirect, 1 test-page quarantine and 1 sampled-404 quarantine.

Only E003 `/sitemap_index.xml` is authorized as an executable application redirect in this phase.

## Storefront evidence

Executed with pinned Node 24.21.0 / pnpm 12.3.4:

```text
pnpm --filter @daromarket/storefront lint
pnpm --filter @daromarket/storefront typecheck
pnpm --filter @daromarket/storefront test
pnpm --filter @daromarket/storefront build
node scripts/foundation/test-storefront-shell.mjs --channel=chrome
```

The production build registers `/sitemap_index.xml` as a dynamic route. Chrome 153 HTTP evidence verifies one-hop 308 to the absolute current-host `/sitemap.xml` with `Cache-Control: no-store`; the destination remains the Phase 11 dynamic sitemap index.

Existing Home/Category/Brand/PDP/robots/sitemap route regressions in the Shell harness remain green.

## Preservation gate

Reproduce with:

```text
node scripts/foundation/boundaries.mjs
pnpm audit
python scripts/validate-phase13.py
git diff --check
```

The validator freezes API/database/migrations/dependencies and all commerce/discovery behavior. It also forbids executable bulk Product/Category/Brand/content redirects and verifies that the generated map does not silently discard a discovery row.

## Limits / launch blockers

- Q-SEO-01 remains open: traffic, revenue, backlink and approved URL-value evidence is unavailable.
- Q-SEO-02 remains open: intentional legacy Home/blog/category/facet landing decisions are not approved.
- Legacy Product/Category/Brand source-of-record identity exports are still required before owner mapping/import.
- Content and utility target runtimes are incomplete.
- Host/scheme redirects must be implemented and tested at production ingress rather than assumed from local application behavior.
- Final Search Console submission/monitoring, production crawler checks and redirect retention operations remain deployment-stage tasks.

Phase 13 therefore closes **migration preparation**, not the Class-D production cutover gate.
