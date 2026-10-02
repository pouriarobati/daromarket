# Admin Job Operations

Status: implemented on `feature/admin-jobs-operations`.

## Scope

- Replaces the placeholder Jobs navigation item with a real `/operations/jobs` workspace.
- Reuses the existing `admin.job.list` and `admin.job.action` contracts and the existing Outbox delivery state machine.
- Supports server-side filtering by delivery state and consumer code with cursor pagination.
- Exposes delivery state, attempts, next-attempt time and the safe last-error code.
- Only `dead_letter` deliveries expose operator actions.
- Replay resets the delivery for retry through the existing backend workflow.
- Resolve requires an explicit resolution code and reason.
- Existing capability boundaries are preserved:
  - `operations.jobs.read` for viewing.
  - `operations.jobs.manage` for replay/resolve.
- Existing If-Match, CSRF/Origin, idempotency and Audit behavior remains authoritative.

## Validation

- Admin lint: PASS.
- Admin TypeScript typecheck: PASS.
- Admin tests: 5/5 PASS.
- Admin production build: PASS.
- Admin entry bundle: 407.8 KiB against the 450 KiB budget.

No Storefront, API contract, database or worker implementation is changed by this feature.
