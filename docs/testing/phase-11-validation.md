# Phase 11 Validation

Status: **PASS for the current Product / Category / Brand sitemap and robots subset.**

Baseline: `d3fb426` (completed Phase 10).

## Contract and application gates

Executed with pinned Node 24.21.0 / pnpm 12.3.4:

```text
pnpm contracts:check
pnpm --filter @daromarket/api-contracts build
pnpm --filter @daromarket/api-client build
pnpm --filter @daromarket/api lint
pnpm --filter @daromarket/api typecheck
pnpm --filter @daromarket/api test
pnpm --filter @daromarket/storefront lint
pnpm --filter @daromarket/storefront typecheck
pnpm --filter @daromarket/storefront test
```

Result: PASS. API tests: **8/8**. Storefront tests: **45/45** including four sitemap/robots pure tests.

The API-contract package is rebuilt before API lint because generated declaration consumers must reflect the newly generated Sitemap schemas.

## Real integration

Executed:

```text
pnpm infra:status
pnpm test:integration
```

PostgreSQL development/test and Garage S3 were healthy. Result: **7/7 PASS**.

Integration verifies:

- real `storefront.navigation` contains the active routed fixture Brand, closing the Phase 10 backend gap;
- Product sitemap contains all 24 published phase fixture Product routes while coexisting with the wider persistent test corpus;
- Category and Brand fixture routes appear in their owner partitions;
- invalid sitemap owner kind is 400 and an out-of-range partition is 404;
- changing the Brand route metadata to `indexable=false` decrements the exact Brand sitemap count by one and removes that URL immediately;
- the same Brand page remains directly resolvable with `seo.indexable=false`, proving noindex is distinct from availability.

Latest local smoke measurements in this run: upload finalize about 869.6 ms, publish about 70.4 ms / 45 SQL statements, PDP 20-read P95 about 28.2 ms, Category PLP 20-read P95 about 35.5 ms. These are local evidence, not production SLOs.

## Production build and HTTP/browser evidence

Executed:

```text
pnpm --filter @daromarket/storefront build
node scripts/foundation/test-storefront-shell.mjs --channel=chrome
node scripts/foundation/test-storefront-search.mjs --channel=chrome
node scripts/foundation/test-storefront-product-discovery.mjs --channel=chrome
```

Result: PASS on installed Chrome **153.0.8010.48**.

The production build registers `/robots.txt`, `/sitemap.xml` and `/sitemaps/[kind]/[page]` as dynamic routes.

The Shell production harness verifies:

- `robots.txt` is text/plain, no-store, contains an absolute current-host Sitemap directive and adds no `Disallow` rule;
- sitemap index is XML/no-store and references Product, Category and Brand partitions only;
- Product partition emits absolute canonical owner URLs and no fabricated `lastmod`;
- arbitrary Search partition and out-of-range Product partition return 404;
- simulated sitemap API outage returns 503/no-store with a positive Retry-After value.

Existing Shell/Home/Category/Brand/PDP, Search and Product Discovery regression suites remain green.

## Preservation gate

Reproduce with:

```text
node scripts/foundation/boundaries.mjs
pnpm audit
python scripts/validate-phase11.py
git diff --check
```

The validator freezes dependencies, migrations, Admin, ProductCard/PDP/Search commercial semantics and Phase 08 sort rules while requiring authoritative sitemap eligibility, exact API schemas, dynamic no-store Storefront routes, Phase 10 Brand navigation closure and runtime evidence.

## Limits

- Sitemap currently covers only executable Product, Category and Brand owner routes.
- Home and Content are omitted until their canonical/indexability runtime contracts are complete.
- Search, facet/sort query states, utilities and private pages are excluded.
- No final migration redirect map or legacy URL retirement decision is made.
- No `lastmod`, priority or changefreq value is emitted without an authoritative meaning.
- Production-scale sitemap latency/size, Search Console submission and deployment smoke checks remain later gates.
- Pinned Playwright Chromium remains unavailable through the previously blocked CDN path; browser evidence uses installed Chrome 153.
- Manual Search Console verification and production crawler observations remain deployment-stage work.
