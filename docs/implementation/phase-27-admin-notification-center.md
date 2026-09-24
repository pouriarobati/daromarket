# Phase 27 — Admin Notification Center

Status: implemented.

## Scope

- Durable staff notification inbox.
- Global, principal-targeted, and capability-targeted visibility.
- Severity levels: info, success, warning, error.
- Optional resource references and expiry.
- Per-staff read and dismiss receipts.
- Unread counter in the Admin top bar.
- Dedicated Notification Center with unread/read filtering.
- No synthetic seed notifications; producers can write durable notifications when real operational events occur.

## Validation

- API typecheck: pass.
- Admin typecheck: pass.
- Contract generation/check: pass.
- Migration validation and integration regression suite required before merge.
