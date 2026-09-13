# Application migrations

No commerce schema exists in Phase 04. This directory is intentionally free of migration files. The backend-private Kysely migrator is invoked explicitly with separate migration credentials; application startup never migrates. Add reviewed forward/rollback migration modules only when Phase 05 authorizes their schema. Test migrations live only in isolated integration fixtures.
