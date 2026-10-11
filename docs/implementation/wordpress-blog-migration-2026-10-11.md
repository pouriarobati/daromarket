# Production WordPress blog migration — 2026-10-11

## Scope and protection

- Read-only capture from `https://daromarket.com`. Never write to the production WordPress instance or database.
- Import is restricted to an explicitly configured local `DARO_DB_URL` (loopback only) with an affirmative `--apply` argument.
- Full original WordPress REST post JSON, original article HTML, original HTML `<head>` SEO metadata, and safely rendered HTML are retained separately in `content_article_wordpress_legacy`.
- The immutable snapshot and media bytes are intentionally excluded from Git. Local snapshot: `<repo>/.local/migration/wordpress-blog/2026-10-11/`.

## Captured source and local verification

| Resource                                          | Source |   Local destination | Result                     |
| ------------------------------------------------- | -----: | ------------------: | -------------------------- |
| Published posts                                   |    358 |                 358 | Every source post imported |
| WordPress categories                              |      9 | References retained | PASS                       |
| WordPress tags                                    |    127 | References retained | PASS                       |
| WordPress public authors                          |      5 | References retained | PASS                       |
| Post ↔ taxonomy relationships                     |    586 |                 586 | PASS                       |
| Source HTML byte-exact                            |    358 |                 358 | PASS                       |
| Rank Math HTML-head SEO JSON byte/value preserved |    358 |                 358 | PASS                       |
| Original WordPress REST post payload              |    358 |                 358 | PASS                       |
| Publication date                                  |    358 |                 358 | PASS                       |
| Featured-image associations                       |    358 |                 358 | PASS                       |
| Distinct media URLs discovered                    |  3,681 |    3,678 downloaded | 3 pre-existing 404s        |
| Downloaded media with matching SHA-256 in storage |  3,678 |               3,678 | PASS                       |

The independent database audit at the time of import reports `ok:true` and `failures:[]` for migrated resources. Full original SEO data include canonical URLs, metadata, robots, Open Graph, and JSON-LD; stored unmodified in the WordPress legacy table. The new article route emits canonical URLs for the new `/blog/<slug>` paths, Twitter/Open Graph tags, BlogPosting and breadcrumb structured data, and redirects legacy root article URLs to avoid duplicate indexing.

### Source-origin exceptions (not importer omissions)

WordPress itself returns HTTP 404 for these three variants of the _same_ image from article ID **5892**, **هرآنچه که درباره ویتامین C باید بدانید**:

- `/wp-content/uploads/2021/05/خواص-قرص-جوشان-ویتامین-سی.jpg`
- `/wp-content/uploads/2021/05/خواص-قرص-جوشان-ویتامین-سی-600x368.jpg`
- `/wp-content/uploads/2021/05/خواص-قرص-جوشان-ویتامین-سی-200x123.jpg`

Restore the original file from the old WordPress media library/backups before asserting _100% image recovery_. Details and errors are in `media-errors.jsonl`. Six source posts do not supply `og:image` (IDs 8644, 8762, 8777, 8861, 9148, 19806); their source metadata are faithfully retained, and the new route falls back to the article's featured media when available.

## Commands

From repository root:

```powershell
# Read-only snapshot. --resume safely reuses downloaded files after interrupted network activity.
node scripts/migration/wordpress-blog-snapshot.mjs --output ".local/migration/wordpress-blog/2026-10-11" --download-media --resume

# Verify all source entity counts, manifest/SHA-256 checksums, and explicitly logged media errors.
node apps/api/scripts/wordpress-blog-verify.mjs --snapshot ".local/migration/wordpress-blog/2026-10-11"

# Read-only preflight — reports problematic URLs/slugs/SEO.
node apps/api/scripts/import-wordpress-blog.mjs --snapshot ".local/migration/wordpress-blog/2026-10-11"

# Controlled local environment migration, after reviewing media errors and migrations.
# NOTE: --acknowledge-source-404 explicitly records the three known broken WordPress-origin URLs.
node apps/api/scripts/import-wordpress-blog.mjs --snapshot ".local/migration/wordpress-blog/2026-10-11" --env ".local/api.env" --apply --acknowledge-source-404

# Independently reconcile source posts, SEO, original HTML, author/category/tag relations, and local media.
node apps/api/scripts/verify-imported-wordpress-blog.mjs --snapshot ".local/migration/wordpress-blog/2026-10-11" --env ".local/api.env"

# HTML sanitization/remapping regressions
node --test apps/api/scripts/import-wordpress-blog.test.mjs
```

The importer is idempotent on unchanged post payloads. If any source post changes, it refuses a silent overwrite; perform a controlled delta migration instead.

## Local-only migration ledger reconciliation

The original **development and test** databases imported the WordPress archive under the temporary filename `0072_wordpress_blog_legacy.js` before the Tipax parcel-dimensions migration was published as `0072_tipax_parcel_dimensions.js`. The canonical source tree intentionally assigns the archive migration to `0073_wordpress_blog_legacy.js`; do **not** reuse the old filename in deployment.

A one-time guarded utility, `scripts/migration/reconcile-local-blog-tipax-ledger.mjs`, verified the legacy table structure, preserved **358** locally imported articles and reconciled the Kysely history in both local databases. It also applied the exact Tipax dimensions DDL in the same transaction. Afterward the canonical Migrator ran successfully against both development and test databases. No WordPress payload was discarded. The utility refuses production/staging, unsupported schema states and repeated application; default mode rolls back after preflight. This utility is **not** a replacement for running normal migrations in clean staging/production environments.

## Remaining deployment checks

1. Confirm source WordPress does not contain newly published or modified posts since the snapshot; perform a cutover delta reconciliation.
2. Fix three old broken image URLs or preserve them as explicitly accepted source exceptions.
3. Test the new article route and all image profiles via actual HTTP responses, across desktop/mobile, before SEO indexing is enabled.
4. Test permanent redirects from a representative sample of old one-segment URL paths and check that none conflict with an existing commerce route.
5. Verify that admin editing for imported rich HTML is gated or uses a supported rich-content editor; the legacy HTML archive must never be discarded or silently overwritten by the simple-block editor.
6. Promote code and data to staging only after provider/infra release checks; no WordPress production content has been modified by this work.

**Status:** Source capture, preservation, local import and database reconciliation complete. Browser staging/production cutover, original-media recovery and admin rich editing require separate checks.
