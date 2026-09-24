# Phase 25 — Admin Audit Log

Status: implemented.

- Dedicated Admin workspace at `/operations/audit`.
- Uses the existing append-only `audit_log` source of truth; no parallel log store.
- Every search requires an explicit operational purpose and is itself audited.
- Maximum query window remains 31 days.
- Filters: date range, resource type/id, actor, action code, and request ID.
- Detail reads require the same purpose and are also audited.
- Cursor pagination uses the existing bounded audit API.
