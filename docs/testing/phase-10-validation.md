# Phase 10 Validation

Status: **PASS for the supported Homepage Brand-discovery subset.**

Baseline: `a3f8102` (completed Phase 09 Brand PLP).

## Storefront gates

Executed with pinned Node 24.21.0 / pnpm 12.3.4:

```text
pnpm --filter @daromarket/storefront lint
pnpm --filter @daromarket/storefront typecheck
pnpm --filter @daromarket/storefront test
pnpm --filter @daromarket/storefront build
node scripts/foundation/test-storefront-shell.mjs --channel=chrome
```

Result: PASS. Storefront tests: **41/41**. Production build and route type generation pass.

Home component tests verify Category and Brand API order, exact supplied paths, unsupported merchandising omission, Category-empty/Brand-present independence and Brand-module omission when no Brands are supplied.

## Browser evidence

Result: PASS on installed Chrome **153.0.8010.48** through the existing 13-viewport Shell/Home harness.

The Home harness validates:

- five API-ordered Category links and five API-ordered Brand links;
- Brand heading and semantic native navigation;
- 320/390/768/1024/1280 reflow at 1/2/3/4/5 columns for both grids;
- no horizontal overflow and >=44px navigation targets;
- No-JS Category and Brand navigation;
- 320px viewport with 200% text remains one column with no horizontal overflow.

Existing Category/Brand/PDP/Shell route/status regressions in the same harness remain green.

## Preservation gate

Reproduce with:

```text
pnpm contracts:check
node scripts/foundation/boundaries.mjs
pnpm audit
python scripts/validate-phase10.py
git diff --check
```

The validator freezes API/backend/database/migrations/dependencies, ProductCard/PDP/PLP/Search/Brand PLP behavior and requires direct API-ordered Brand rendering with no clientification or merchandising fabrication.

## Limits

- Brand logos/editorial/curation are absent because `NavigationView` does not supply them.
- Home SEO/composition metadata remains unchanged and separately gated.
- This phase does not prove merchandising effectiveness or production analytics outcomes.
- Pinned Playwright Chromium remains unavailable through the previously blocked CDN path; browser evidence uses installed Chrome 153.
- Manual screen-reader, physical-device, cross-engine and approved visual-baseline review remain separate limits.
