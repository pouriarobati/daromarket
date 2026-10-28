# Search UX Consolidation — 2026-10-28

## Observed baseline

- `/search/` without query returned an older form, footer and static suggested phrases.
- `/search/discover/` already handles search focus, local history, catalog-derived suggestions, categories and typed suggestions.
- `/search/?q=...` supplies result cards, filtering, sort, infinite scroll, and `noindex, follow`.
- The API operation `topSearchKeywords` currently derives its strings from largest published categories, **not** measured customer query popularity.

## Decision

Consolidate the empty entry point, **not** the search results capability.

- For the bare `/search/` path, and `/search/?q=` or whitespace-only `q` with no other parameters, return a permanent same-origin redirect to `/search/discover/`.
- Preserve validated parameterized URLs (including legacy queryless sort/facet URLs) unchanged; they can be reviewed separately without breaking existing links.
- Preserve `/search/?q=...`, all query, pagination, facets and sort semantics, and the accepted `noindex, follow` policy.
- The header already opens the dedicated discovery experience; do not add a second autocomplete implementation.
- The discovery top-keyword section is relabelled **«عبارت‌های پیشنهادی»** because the backend does not measure actual popularity. Keep the existing explanatory provenance.
- Replace the misleading no-results «مشاهده همه محصولات» link to the empty search route with navigation to the category directory.
- Hide «۰ فعال» on the mobile filter trigger while retaining the real count when filters are applied.
- Add a nonblocking loading skeleton, accessible state and recoverable error (retry or edit query). Preserve aborting stale requests and do not expose raw API errors.

## Acceptance / validation

- Bare and blank `q` redirect; parameterized result pages and legacy functional filters are preserved.
- Suggestions are shown above history while typing, without implying search frequency data not collected.
- Empty-result recovery and filter counts work at mobile and desktop widths, with no horizontal overflow.
- Search routes stay noindex and out of the sitemap.
- Feature does not modify the backend, data, search scoring, pricing or inventory.

## Follow-ups

- Curated search trending should use reviewed privacy-preserving aggregated metrics if a business requirement establishes suitable data collection; catalog size is not search popularity.
- A future dedicated PLP can replace legacy queryless `?sort=bestSelling` routes after a separate navigation/SEO review.
