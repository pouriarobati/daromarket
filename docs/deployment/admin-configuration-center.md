# Admin Configuration Center — staged, audited and encrypted

The administrative route `/settings/configuration` is a separate **control plane** for
an allowlist of provider credentials and low-risk runtime settings. It is NOT the source
of truth for bootstrap secrets, database credentials, identity keys or S3 keys.

## Decision and deviation from the earlier secret handoff

**Previous decision:** third-party credentials were to be injected exclusively from the
deployment provider's secret store (`secret-management-handoff.md`).

**Reason for change:** the owner explicitly needs to replace supported third-party
credentials in Admin without editing deployment variables each time.

**New boundary:** deployment-only bootstrap secrets stay in the provider secret store;
allowlisted _provider credentials_ may instead be stored as authenticated ciphertext in
PostgreSQL, encrypted using a vault key held solely by the deployment provider.

**Trade-offs:** this increases the application/database attack surface and makes safe
vault-key backups, access control, migrations and cross-replica restart coordination
operational requirements. It does not expose the vault key or plaintext in Admin. A
provider-native secrets API would reduce the custom vault burden, but no supported
Hamravesh secrets-management API was verified for this integration.

## Required bootstrap settings on Hamravesh

- `DARO_CONFIG_SCOPE=staging` (use `production` only for a genuinely separate production deployment).
- `DARO_CONFIG_VAULT_KEY`: a **random 32-byte key encoded in canonical base64**, created outside
  the app and stored only in the hosting provider's secret-variable service, separately for
  staging and production. Do not commit, paste in chat, log, expose or send this key to the browser.
- Existing `DARO_DB_URL`, identity credentials and the remaining deployment settings stay in the
  hosting provider's secret store. Database migration `0093` must finish before enabling vault.
- Do not copy encrypted rows from staging to production, since the scope and vault keys must differ.

The first save does not hot-swap a provider. Both API and background worker read encrypted
overrides at **process start**, pass their merged settings through the same configuration
validator used for environment variables, and fail closed if decryption or validation fails.
After a change, roll out **both** processes in a controlled window, confirm their readiness,
and validate provider connectivity with separate non-charging tests. Payment credential
rotation needs a drain window for in-flight attempts/callback verification. The panel can
identify pending changes for its API instance but cannot prove that every worker replica
has restarted; operators must verify the rollout in Hamravesh.

## Access

Permission migration seeds `system.config.read`, `system.config.manage` and
`system.config.rotate`. It grants only **redacted read access** to existing administrator
roles. Explicitly grant edit/rotation capabilities to a tightly scoped owner role via
existing staff/role management. Replacing a
secret requires both `system.config.manage` and `system.config.rotate`, plus a staff
session authenticated with TOTP. Every change needs a reason and is audited by **field
name only**, never credential value. API GET results and API responses never include secret
values. Secrets are encrypted with AES-256-GCM and per-key authenticated context before
storage. The key material is outside PostgreSQL and outside the application database.

`DARO_CONFIG_SCOPE` and `DARO_CONFIG_VAULT_KEY` are not editable in Admin. Without both,
the center is explicitly read-only. Expanding the allowlist requires a reviewed code change
and tests; arbitrary environment variable writes are intentionally forbidden.

## Rollout and test checklist

1. Run DB migration 0093; provision the narrowly scoped role in the staff access panel.
2. Configure the scope and vault key in the host's secret-variable system.
3. Verify no secret plaintext appears in GET, response bodies, audit, error logs or browser storage.
4. Save a non-secret timeout; verify the UI reports **pending restart**; restart API/Worker;
   verify health/readiness and actual value in the next deployment.
5. Rotate a test-only provider credential, run provider connection checks without a charge.
6. Verify missing TOTP, missing capability, stale If-Match and invalid values are rejected.
7. Verify two concurrent updates to the same key do not silently overwrite each other.
8. For payment: drain pending attempts before rotation, replay callbacks safely and verify
   success/failure/retry behavior before accepting live traffic.
9. Back up the vault key securely: losing it makes the encrypted DB overrides unreadable.

Operator note: the runtime config center **does not** provision secrets into Hamravesh
for the first time; bootstrap credentials and vault key remain deployment-managed.
