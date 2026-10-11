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
