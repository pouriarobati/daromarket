# Staff access, audit and operations contracts

Prefix `/api/v1/admin`. Active staff session and current listed capability are mandatory; CSRF/Origin on writes. I=Idempotency-Key, M=If-Match. Privileged changes include redacted Audit and authorization guard; resource reads use field filtering. [Schemas](../schemas.md), [errors](../errors.md), [conventions](../conventions.md) apply. Create201, read/action200. DC35-09/10 supplies initial configurable templates; explicit per-principal delegation scope and staff-session-v1 provisioning/login are defined.

| Operation ID | Method / path | Permission | Request -> response | Validation / domain errors | Retry |
| --- | --- | --- | --- | --- | --- |
| admin.staff.list | GET /staff | staff.read | CursorQuery plus status? -> CursorPage<StaffView> | updatedAtDesc/id, no credential fields | - |
| admin.staff.get | GET /staff/{id} | staff.read | ID -> StaffView | current membership/access | - |
| admin.staff.create | POST /staff | staff.manage | StaffCreate -> StaffView | verified staff Principal, controlled provisioning; Conflict | I |
| admin.staff.disable | POST /staff/{id}/disable | staff.manage | Reason -> StaffView | last-access-admin/replacement guard; session revoke; Conflict | IM |
| admin.staff.roles | PUT /staff/{id}/roles | staff.roles.assign | AssignRoles -> StaffView | grantable subset, no self escalation; Conflict | IM |
| admin.role.list | GET /roles | role.read | CursorQuery -> CursorPage<RoleView> | codeAsc/id, current grants | - |
| admin.role.get | GET /roles/{id} | role.read | ID -> RoleView | no inferred wildcard powers | - |
| admin.role.create | POST /roles | role.manage | RoleWrite -> RoleView | known capability catalog/grantable scope; Conflict | I |
| admin.role.update | PUT /roles/{id} | role.manage | RoleWrite -> RoleView | root version, immutable code, self/grant impact; Conflict | IM |
| admin.role.retire | POST /roles/{id}/retire | role.manage | Reason -> RoleView | assigned staff/last-access-admin impact; Conflict | IM |
| admin.permission.list | GET /permissions | role.read | CursorQuery -> CursorPage<PermissionView> | codeAsc, read-only maintained catalog | - |
| admin.audit.search | GET /audit-log | audit.read | AuditFilter -> CursorPage<AuditView> | bounded date range/purpose, field filtering, access audit | - |
| admin.audit.get | GET /audit-log/{id} | audit.read | purpose query -> AuditView | sensitive access recorded, no full entity dump | - |
| admin.job.list | GET /job-deliveries | operations.jobs.read | CursorQuery plus state?/consumerCode? -> CursorPage<JobView> | due/updatedAt,id; payload/secret excluded | - |
| admin.job.action | POST /job-deliveries/{id}/actions | operations.jobs.manage | JobAction -> JobView | dead-letter/lease/receipt guards; Conflict/InvalidStateTransition | IM |

Staff login is not role provisioning. The following rows use staff realm preauth/session CSRF/Origin/rate control and approved proof channels; a commerce capability cannot be required before authentication. Generic errors avoid account enumeration. The staff-session-v1 profile defines password+TOTP, TTL and controlled enrollment/provisioning; production recovery-runbook approval remains separate. The password stage and TOTP stage use the existing challenge/verification operations below; factor enrollment/recovery remains controlled provisioning, not an unbounded public API.

| Operation ID | Method / path | Permission | Request -> response | Validation / domain errors | Retry |
| --- | --- | --- | --- | --- | --- |
| admin.identity.csrf | GET /identity/csrf | preauth | empty -> CsrfView | staff preauth context, no-store | - |
| admin.identity.challenge | POST /identity/challenges | preauth | StaffLoginRequest -> StaffChallengeView | password/preauth/CSRF/Origin; generic failure, no staff access until TOTP | I |
| admin.identity.verify | POST /identity/challenge-verifications | preauth | StaffVerifyRequest -> SessionView | bound TOTP counter/expiry/replay, rotate context/session; AuthenticationRequired | I |
| admin.identity.session | GET /identity/session | staff | empty -> SessionView | expiry/revocation/current staff membership | - |
| admin.identity.logout | POST /identity/logout | staff | empty object -> `{revoked:true}` | server revoke/clear cookie; harmless already-revoked result | I |

Each authentication transition appends security audit without secrets. Sensitive proof/session replay follows the same bound-preauth exception as the [customer identity contract](../storefront/identity.md), using a completely separate realm.
