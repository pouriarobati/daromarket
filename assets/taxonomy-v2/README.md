# Daromarket category photography (v2)

25 coordinated, transparent-background WebP cutouts for the current local taxonomy:
seven root categories and 18 subcategories, each mapped by category ID in
`scripts/media/sync-local-category-photo-artwork.mjs`.

The photography is illustrative and does **not** depict any particular SKU or
brand promise. It was generated for category navigation, not product detail pages.
Files are roughly 512×512 px and approximately 16–43 KB each.

## Apply to local development

Run from the repository root, with the existing *local-only* admin auth config:

```powershell
node scripts/media/sync-local-category-photo-artwork.mjs --assets assets/taxonomy-v2 --auth-config D:\Daromarket\project\.local\local-admin.json --state-file D:\Daromarket\project\.local\taxonomy-v2\upload-state.json --apply
```

Omit `--apply` for read-only preflight. This script intentionally targets
`http://localhost:4173` and refuses to proceed unless all 25 expected
active taxonomy IDs are present. It uploads via the normal Admin media API,
waits for processing, then updates the matching category record. The previous
media assets are retained for rollback.

After upload, verify the public catalog's 25 `webp-320` derivatives retain
an alpha channel and render correctly at mobile and desktop breakpoints.

Do not reuse the generated cutouts as branded product images.
