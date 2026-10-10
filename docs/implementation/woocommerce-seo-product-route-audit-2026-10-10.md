# WooCommerce product URL parity audit — 2026-10-10

**Status: source/target route audit complete; no redirects applied. SEO sign-off still required.**

## Scope and proof

- SHA-256 verified October 9 full WooCommerce snapshot; 1,765 public Product objects. Existing target `route_claim` Product routes and stable target SKU codes `LEGACY-WC-<id>` were fetched read-only from local development PostgreSQL.
- The source `permalink` must be HTTPS at `daromarket.com`, with no query, fragment or credential. Target and source path equivalence is compared after UTF-8 URL-decoding, NFC normalization and trailing-slash normalization. We do **not** collapse unrelated titles or fuzzy-match Product names.
- Unapproved variable parent candidate UUIDs are displayed for human review only. One stale target SKU source ID `20558` remains independent; no redirect or ID merge is inferred.

## Actual results

| Classification                       |     Count | Meaning                                                                                                                                                   |
| ------------------------------------ | --------: | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `preserve_exact`                     |     1,033 | Same canonical Product pathname (including Persian and percent-encoding equivalence)                                                                      |
| `redirect_review_required`           |       712 | Proven simple Product identity through stable SKU code; source and target path differ; review whether preserve source alias or approved 301/308 to target |
| `missing_source_product_in_target`   |        12 | No proven operational target Product; 12 disabled draft SKU experiments exist **only in isolated Clone**                                                  |
| `variable_parent_mapping_unapproved` |         8 | Target UUID is only a unique candidate, not an approved identity mapping                                                                                  |
| **Total**                            | **1,765** | Full captured Product corpus                                                                                                                              |

These numbers are **observed route parity**, not observed live Google traffic, impressions, indexation or conversion. Some differences may reflect source URL changes or intentional slug cleanup, but **no redirect should be deployed without reviewing route ownership and business SEO value**. The original source website remains live. A final fresh source snapshot may change these counts.

## Run without production writes

Run the read-only audit using the ignored local database config and previously verified source crosswalk report. Do not store secrets in source code:

```sh
node scripts/migration/woocommerce-seo-route-audit.mjs \
  --snapshot .local/migration/woocommerce/2026-10-09T19-03-13Z \
  --target-env-file .local/migration.env \
  --report .local/migration/woocommerce-target-dry-run-2026-10-10.json \
  --output .local/migration/woocommerce-product-url-parity-2026-10-10.json
```

- The output must be inside `.local/`; file creation is exclusive, never an overwrite.
- No `route_claim` or Redirect records are created, no search metadata changed, no third-party systems contacted.
- Every row includes source Product ID, source public path, candidate target Product UUID/path, classification and false `redirectApproved` flag.

## SEO release requirements

1. Obtain GSC landing-page, click/impression, traffic/backlink and indexation evidence for the entire legacy URL inventory, **not just Products**. The earlier sitemap discovery covered 17 sitemaps / 2,515 URLs, which must be refreshed before cutover.
2. Resolve the twelve missing simple Product destinations and approve the eight variable parent mappings (including twenty Variations); never map by title alone.
3. Preserve valuable canonical Product URLs where feasible. For deliberate changes, approve a one-hop permanent redirect from **exact** old path to validated new canonical path. Prevent loops/chains and missing destinations.
4. Cover Categories, Brand pages, Blog/readings, Landings, paginated and faceted listing URLs, Sitemap/robots, HTTP/HTTPS/www canonicalization, noindex/structured data.
5. Validate post-cutover status/canonical/structured-data response, sitemap freshness, internal links, server log crawl patterns, Search Console and mobile Core Web Vitals.
6. Keep `Q-SEO-01` and `Q-SEO-02` open until reviewed redirect decisions and real production response evidence exist. Nothing in this report authorizes disabling the old site.
