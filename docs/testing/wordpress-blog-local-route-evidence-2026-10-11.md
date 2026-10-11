# WordPress blog local cutover evidence — 2026-10-11

## Production safety
- **Absolutely no production changes**: production WordPress used via public GET only. No write operation or production deployment performed.
- All code changes stay on a non-default branch; do not merge/deploy without a separate staging release review.
- Local development DB and local S3 are 127.0.0.1 endpoints.

## Verification results
- Snapshot: 358 published posts, 358 SEO records, 9 categories, 127 tags, 5 authors, 586 taxonomy edges, 3681 archived media records (including 3 recovered original assets).
- Local database reconciliation: 358/358 article payloads and SEO matched exactly, 3681/3681 asset records.
- Production read-only delta audit: 358/358; no added/deleted/modified post or slug at audit time.
- On independent local renderer (3203) + local API (3102): 716/716 HTTP checks passed across all 358 articles (200 and canonical/title/JSON-LD/noindex) and 358 legacy URLs (308 to /blog/).
- Regression fixed: double-encoding of Persian route params and missing Persian numeral normalization in API slug lookup (WordPress article 15791).
- On standard local ports 3000/3100 after restart, 12/12 sampled checks passed. Full repeat against the proxy exceeded shared development network rate limit of 3000 requests/15 minutes; no rate-limit security policy was disabled.

## Remaining release gates
- Staging environment with verified isolation and no production provider credentials must be provisioned/configured before its browser, media HTTP and redirect smoke tests can run.
- Do not merge this branch into a deployment-triggering branch until staging evidence and rollback plan are approved.
- Imported rich HTML ArticleWrite is now explicitly rejected by the backend with `InvalidStateTransition` / `LegacyHtmlEditorRequired`. A rich HTML-aware editor is still required before staff can edit these articles; publication status operations remain separate.
- The six originally absent WordPress og:image values use fallback media; no fabricated source SEO metadata.

## Additional read-only verification (2026-10-11)
- Confirmed the backend edit lock with `node --env-file=.local/api.env apps/api/scripts/verify-wordpress-rich-html-write-guard.mjs`: a real imported article rejects legacy block-editor updates as `InvalidStateTransition / LegacyHtmlEditorRequired`; its version and source SHA-256 remain unchanged; the database transaction is rolled back explicitly.
- Enumerated 3,681 WordPress media records from the **loopback development database**; local S3 `HeadObject` completed for all **7,362** source/derivative objects. **Zero missing objects and zero byte-length mismatches**. This is a storage-presence and length check, not a claim of full byte-level S3 SHA verification.
- Existing staging smoke harness passed for local-only Storefront `http://localhost:3000`, API `http://127.0.0.1:3100`, Admin `http://127.0.0.1:4173` (health, security headers, noindex, robots, sitemap). This was **not** an externally deployed staging test.
- All repository CI jobs for the PR were still queued on the self-hosted runner at the time of review; CI success must be confirmed before making the PR ready to merge.
- Both scripts fail closed unless `DARO_ENV=development` and database / S3 endpoints resolve to loopback hosts. They make no writes to WordPress production or any production service.

## Inline image HTTP follow-up
- An HTTP image smoke check across 25 distributed articles found one malformed media URL in WordPress article 5892: a foreign host prefix remained ahead of a local asset marker. This was caused by path-only URL replacements running before complete absolute URL replacements for another source host sharing the same path.
- `remapHtml` now resolves **all absolute URL aliases before any pathname-only fallback**; a unit regression exercises two media source hosts with an identical upload pathname.
- Before repairing, all 358 rendered HTML records were backed up under the ignored local migration snapshot directory. The existing guarded `--repair-existing-html` importer ran only against the loopback development database, finding **1** record requiring repair, **0** new article inserts, and **358** preserved records.
- Post-repair: 25 sampled articles returned 200; 54 inline image tags; 78 unique local HTTP media URLs returned image content successfully; **0** HTTP failures.
- Independent snapshot-to-database audit still reports **358/358 original HTML, SEO and WordPress payload exact matches**, and **3681/3681 media records**, with zero failures. A verifier regression now rejects foreign prefixes on internal media markers.
- **No production WordPress data, live media, DNS, routing, infrastructure or deployment was modified.** This is local rendered-HTML repair only.
