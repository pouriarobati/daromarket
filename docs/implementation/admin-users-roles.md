# Admin Users & Roles

Status: implemented on `feature/admin-users-roles`.

## Scope

- Adds an authenticated Admin Access Control Center at `/access`.
- Lists Staff with effective Roles and Capabilities.
- Allows display-name updates, Role assignment and Staff disable.
- Staff disable also revokes active sessions and advances the authorization revision.
- Adds Role list/read/create/update/retire workflows.
- Exposes the executable Permission catalog.
- Enforces `admin_grant_scope`: an operator cannot create or edit a Role with capabilities outside their grantable scope.
- Protects against removing the final active Staff member that retains `staff.manage`, `role.manage` and `staff.roles.assign`.
- Role retirement is blocked while assigned to active Staff.
- All privileged mutations are audited.

## Deliberate boundary

Creating a new Staff identity remains a controlled provisioning workflow. The existing provisioning path owns password setup, TOTP enrollment and enrollment proof. This change does not expose secrets, TOTP seeds or recovery material through the Admin browser.

## API

New operations:

- `admin.staff.list`
- `admin.staff.get`
- `admin.staff.update`
- `admin.staff.roles`
- `admin.staff.disable`
- `admin.role.list`
- `admin.role.get`
- `admin.role.create`
- `admin.role.update`
- `admin.role.retire`
- `admin.permission.list`

All unsafe operations retain Origin/CSRF, Idempotency-Key and If-Match enforcement through the existing generic Admin transport.

## Validation

- Contract generation/check: PASS.
- API lint/typecheck: PASS.
- Admin lint/typecheck: PASS.
- API unit tests: 22/22 PASS, including access-control contract coverage.
- Admin tests: 5/5 PASS.
- API production build: PASS.
- Admin production build: PASS; entry bundle remains below the 450 KiB budget.
- Real integration suite: 11/11 PASS, including a Staff/Role lifecycle subtest covering grant scope, Role creation, assignment, Staff disable and Role retirement.
- Existing clean migration/runtime-boot validation remains PASS during integration execution.

No Storefront runtime file is changed by this feature.
