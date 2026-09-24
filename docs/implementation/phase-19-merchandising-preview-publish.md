# Phase 19 — Merchandising Preview & Publish

## Decision

Homepage merchandising continues to use the existing `home_template_revision` model. No parallel CMS/versioning subsystem is introduced.

The Admin can preview the current draft or a historical revision, inspect revision history, restore a historical revision into the current draft, publish immediately, schedule one future publication, and cancel that schedule.

## Scheduled publication semantics

A scheduled publication captures the current draft revision and template version. While a schedule is pending, the draft is locked against edits, rollback, or immediate publish. This prevents a scheduled campaign from silently changing after approval.

Only one pending publication is allowed per homepage template. The worker sweeps due schedules from PostgreSQL, revalidates publication readiness, and re-checks that the requesting staff principal is still active and still has `content.publish` before publishing.

A stale schedule, revoked permission, or no-longer-publishable content is marked failed instead of being retried indefinitely. Times are persisted as `timestamptz`/ISO instants; Admin input and display use the shared Jalali date-time component.

## Rollback semantics

Rollback never rewrites history. The selected historical revision is cloned into the current draft, after which an operator can preview and publish it normally. The currently published revision remains unchanged until an explicit publish action succeeds.

## Operational guarantees

- Publication, revision transition, template pointer updates, schedule state, and audit writes are transactional.
- Scheduled execution is durable across worker restarts.
- A 15-second worker sweep is non-overlapping within a worker process.
- Staff ownership replaces migration/service ownership correctly on the first Admin mutation.
- Integration coverage exercises preview, schedule locking, cancellation, immediate publish, history, rollback, and due scheduled publication.
