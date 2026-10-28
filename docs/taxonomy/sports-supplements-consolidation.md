# Sports supplements local taxonomy consolidation — 2026-10-28

This is a one-time, **development-only** operational data migration. It does not apply to WordPress production.

## Changes

- Remove redundant root category «مکمل های ورزشی» only after migrating all 18 product memberships.
- Keep root «مکمل بدنسازی», preserving product URLs. Set its primary membership on the three products that previously had sports supplements as primary.
- Create «پمپ و پیش از تمرین» for Pump GTC Doobis and FBR Pump, replacing incorrect FBR «افزایش حجم و وزن» membership.
- Add precise specialist memberships: beta-alanine → amino; carbohydrates → weight/volume; colostrum → general protein (not whey); mass gainers → gainer/weight; retain correct creatine, BCAA, whey, amino, L-carnitine placements.
- Retain and transfer the sports category artwork temporarily to the new pre-workout subcategory, preserving media retention.
- Preserve the **Persian** sports category URL as a redirect to bodybuilding; existing English `sports-supplements` alias already redirects there.
- Migrate ten superseded homepage-category historical references; refuse if any published/draft references appear.
- Update 19 products through catalog domain transactions, create audit events and refresh product search projections.
- Refuse if source category members, product versions, known route claims, parent-child taxonomy, or home references drift.

## Run

From the trusted `D:/Daromarket/main` worktree after API build:

```powershell
node scripts/migration/consolidate-local-sports-supplements.mjs
node scripts/migration/consolidate-local-sports-supplements.mjs --apply-local
```

Default mode is read-only dry-run. Apply requires the exact local development DB and creates an exclusive JSON snapshot under `.local/taxonomy-reconciliation/` before one atomic transaction. Reapplying deliberately fails. Roll back using the captured database snapshot and a reviewed reversal of redirect/projected changes, not by deleting audit history.

## Production policy

Production IDs and catalog memberships may differ. Take a fresh inventory and SEO route audit and prepare a separate reviewed production migration. **Never run this local-only script on production.**

## Acceptance

All 18 source products remain published; all 19 touched products have appropriate specialized categories and the bodybuilding root. No source category, FKs or obsolete search membership remains. Old URL returns permanent redirect, destination works, new pre-workout PLP has intended products, root «مکمل ها» unchanged.