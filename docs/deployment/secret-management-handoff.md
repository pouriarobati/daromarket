# Secret management and production handoff (provider-neutral)

Status: **Preparation only** (2026-10-26). No production target, vault, production credentials or live provider operations have been approved. This document is not a deployment authorization.

## Existing safety boundaries

- Local runtime secrets are ignored under `.local/`; `.env.example` files contain **names only**. Never copy the local values into GitHub, Docker images, frontend variables, support tickets, logs or a chat.
- `D:\\Daromarket\\main\\.local` is a Windows junction to `D:\\Daromarket\\project\\.local`, **not** an independent backup. Changing either path affects the same files.
- `scripts/foundation/security-preflight.mjs` scans tracked files and rejects populated secret examples. GitHub's security workflow also runs full-history Gitleaks; review its result separately. Passing either check is not proof that every historic artifact or runtime log is clean.
- Existing API configuration validates production origins, DB TLS, provider requirements and local-only staff-TOTP bypass. Keep `pnpm launch:preflight` as a separate production contract check.
- Do not delete active local files, database/S3 passwords, identity encryption keys or historical backups until dependencies, restoration and replacement have been verified. Secure deletion on SSDs/Windows may require device-level controls; file deletion does not revoke a third-party credential.

## Secret ownership and activation matrix

| Credential / configuration                                                                                             | Consumer                 | Activation and handoff rule                                                                              |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------- |
| `DARO_DB_URL`                                                                                                          | API and Worker runtime   | Separate restricted runtime DB role; TLS verify-full in Production                                       |
| `DARO_MIGRATION_DB_URL`                                                                                                | Migration job only       | **Never** inject into API/Worker runtime; grant schema privileges only to migration job                  |
| `DARO_S3_ACCESS_KEY`, `DARO_S3_SECRET_KEY`                                                                             | API/Worker media storage | Dedicated scoped bucket credentials per environment                                                      |
| `DARO_IDENTITY_LOOKUP_KEY`, `DARO_IDENTITY_ENCRYPTION_KEY`, `DARO_IDENTITY_KEY_VERSION`                                | Backend identity service | Unique per environment; retain prior decryption material until planned re-encryption/migration completes |
| `DARO_KAVENEGAR_API_KEY` (or legacy OTP webhook token)                                                                 | Backend OTP/SMS          | Separate provider credentials and destinations per environment; never expose in Storefront/Admin         |
| `DARO_TAPIN_AUTHORIZATION`, `DARO_TAPIN_SHOP_ID`                                                                       | Backend shipping         | Enable only after verified sandbox/production account and destination policy                             |
| `DARO_ZIBAL_MERCHANT`                                                                                                  | Backend payment          | Server-only; enable real payment only after business authorization and callback verification             |
| `DARO_DIGIPAY_USERNAME`, `DARO_DIGIPAY_PASSWORD`, `DARO_DIGIPAY_CLIENT_ID`, `DARO_DIGIPAY_CLIENT_SECRET`, merchant IDs | Backend payment          | UAT only on staging; live only on production after merchant onboarding and BNPL policy confirmation      |
| `DARO_NIKSMS_USERNAME`, `DARO_NIKSMS_PASSWORD`                                                                         | Worker contact sync      | Keep worker-only; guard staging/test recipient and never block customer transactions                     |
| `POSTGRES_PASSWORD`, `POSTGRES_TEST_PASSWORD`, Garage credentials                                                      | Local infrastructure     | Preserve for local volumes; provision unrelated production infrastructure credentials                    |

Tipax credentials are not yet present in the inspected backend environment contract; do not infer their names or enable them without the provider's implemented integration contract. Provider identifiers and public origins are configuration metadata, but remain server-side wherever the code contract requires.

## Separation of environments

1. Provision **new**, independent Development, Staging and Production provider accounts/keys wherever providers support them. Do not promote current `.local` tokens to Production. If a provider lacks sandbox credentials, leave calls disabled in staging and use explicit mocks/simulators; do not route staging traffic into a live account.
2. Provision a production secret store **after** hosting selection. Restrict read access to the exact workload identity (API, Worker, migration), encrypt at rest, audit reads/updates, support recovery, and avoid secret values in CI logs or CLI history.
3. Inject credentials only at **runtime** (or via secure mounts). Never pass secrets via Docker `ARG`/`ENV` build instructions, `VITE_*` or `NEXT_PUBLIC_*`. Do not bake `.local` into images.
4. Default outbound SMS, Tapin, Zibal, Digipay and NikSMS integrations to disabled until real-account checks and operational/business sign-off. Preserve local payment simulations as local-only.
5. Before turning on production providers, validate exact origin/callback domains, trusted proxy ranges, TLS certificates, recipient policies, database roles, SMS caps, idempotency, rate limits and monitoring without logging raw secrets.
6. Capture only secret **name**, owning workload, provider account, creation date, intended rotation date, approver and test result in the handoff ledger. Never record the secret **value** in the ledger.

## Rotation, incident response and cleanup

- On suspected exposure, revoke/rotate the provider credential at the provider first, install the replacement in the secret store, verify affected flows, then remove obsolete local copies. Deleting a file alone does not invalidate its token.
- For ordinary rotation, overlap old/new credentials when supported; verify a successful read/write/callback, then revoke the old credential. Record only metadata and confirmation.
- **Exception: identity lookup/encryption keys.** Rotation may invalidate lookups or make existing encrypted customer data unreadable. Require a versioned read-old/write-new and re-encryption plan, tested backup/restore and owner approval before altering these values.
- Enumerate ignored `.local` backups, IDE/process dumps, logs, Windows backups and CI artifacts before cleanup. Remove stale copies only after identifying exact paths, confirming no runtime dependency, and establishing recoverability. Never recursively delete `.local` or database volumes.
- If Git history contains a leaked value, rotate/revoke it. Do not rewrite shared Git history or force-push `main` without a separately approved incident procedure.

## Host-independent acceptance checks

- [ ] `node scripts/foundation/security-preflight.mjs` passes with sanitized examples.
- [ ] `node --test scripts/foundation/security-preflight.test.mjs` passes.
- [ ] GitHub Gitleaks full-history workflow is green; investigate and rotate any verified exposure.
- [ ] Source examples list all enabled providers without embedding real values.
- [ ] No runtime secrets are supplied to frontend build/public environment variables.
- [ ] Local service credentials and encrypted customer data remain available for current tests.
- [ ] Every future production credential has a different provider account/key, owner, minimum privileges, rotation plan and recovery plan.
- [ ] Hosting-specific vault configuration, `launch:preflight`, smoke tests, and real provider activation remain **pending** until host choice and explicit Production authorization.
