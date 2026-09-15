# Application migrations

Phase 05 adds five ordered, reviewed application migrations: identity/audit/outbox; Catalog/media/SEO/Search; Pricing/Inventory/append-only grants; media write fencing; and empty-only simple-slice scope cleanup with browse indexes. Migration 0005 refuses populated attribute structures and never deletes records. The one-SKU slice preserves the unique option-signature constraint without unused advanced variant tables.

Run `pnpm db:prepare` then `pnpm db:migrate` explicitly with the separate migrator configuration. Runtime startup never migrates or resets data. Correct deployed schemas through forward migrations; no destructive downgrade is supplied. The guarded integration validator tests zero-to-partial-to-latest, repeat no-op, append-only grants, and real runtime application boot in a fresh isolated schema. See [operations](../../../docs/implementation/phase-05-operations.md).
