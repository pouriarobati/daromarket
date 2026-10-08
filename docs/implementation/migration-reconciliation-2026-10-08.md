# Migration sequence reconciliation — 2026-10-08

## Observed failure

A local development database had already applied `0056_tapin_shipping_provider.js` and
`0057_tapin_geo_mapping.js` from the unmerged Tapin worktree, while the current
repository contained `0056_content_readings.js` instead. That left the Content
tables absent from development and caused 500 responses from Storefront Home and
Readings endpoints. The local test database had applied Content at the old
`0056_content_readings.js` name but had not applied the two Tapin migrations.

## Decision

Use one canonical, strict Kysely history on all environments:

1. `0056_tapin_shipping_provider.js` — original, byte-for-byte from Tapin worktree
2. `0057_tapin_geo_mapping.js` — original, byte-for-byte from Tapin worktree
3. `0058_content_readings.js` — original Content DDL, renamed without SQL changes

The Tapin migrations are retained as schema history; this does **not** imply that
the Tapin provider application integration or secrets have been released.
Kysely's default ordered-migration check remains enabled, and no migration is
reapplied in the development database. A fresh database receives all three in
canonical order.

## One-time local reconciliation (performed)

Both databases were backed up separately into the git-ignored `.local/backups/`
directory before any migration-ledger modification.

- **Development:** after including the two Tapin migration files and moving
  Content to 0058, `pnpm db:migrate` applied Content normally. All existing
  Tapin tables and history were preserved.
- **Test:** a precondition-checked, test-only transaction first confirmed that
  the Content schema and former ledger entry existed and Tapin schema/entries did
  not. It applied the original Tapin migration modules and replaced the previous
  Content ledger name with the canonical 0058 entry in ordered timestamps.
  The original Content ledger timestamp and reconciliation metadata are preserved
  in `.local/backups/migration-reconciliation-test.json`. This changes only the
  **local test** database; do not apply this one-time ledger operation to
  staging or production.
- Migration history was never truncated, and no data tables were reset.

## Verification and cautions

Run `pnpm db:migrate` again (must be a no-op for both databases), then
`pnpm test:integration` (includes a fresh-schema migration upgrade test).
Verify `GET /api/v1/storefront/home`, Storefront Home, and `/blog/`.
HTTP 200 alone is insufficient to establish page content quality.

**Deployment gate:** any staging/production database must be independently
inspected for its exact executed migration names and table structure before
running migrations. Do not replay this local test ledger correction in other
environments. The Tapin worktree still has uncommitted application work, which
must be reviewed and integrated separately.

## Validation evidence (local, 2026-10-08)

- Development and test migration ledgers: identical 58-entry ordered histories.
- `pnpm db:migrate`: PASS on both existing databases, repeated without error.
- `pnpm test:integration`: **28/28 PASS**, including Homepage preview,
  scheduled publication, rollback, and fresh-schema migration replay.
- Local HTTP smoke: Storefront Home and Readings 200; Home API 200.
- No production deployment was performed.
