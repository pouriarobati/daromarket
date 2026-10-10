# NikSMS address-book synchronization

**Integration status:** Backend adapter implemented and feature-flagged. **Not live-enabled, no real contacts sent.** The target NikSMS group must already exist with the exact name `دارومارکت`.

## Behavior

- Every successful customer OTP login/registration queues a contact sync in PostgreSQL; account updates queue a recheck.
- Only Backend/Worker communicates with NikSMS; the browser never calls NikSMS.
- Queue errors are isolated by a PostgreSQL savepoint. Provider errors trigger the background job retry/backoff and never block OTP verification.
- Normalize Iranian mobile numbers and inspect the complete list of members in the uniquely named NikSMS group.
- If the mobile already exists in the group, do not create another contact.
- If absent, send the normalized `Mobile` and `GroupId`. Only when `customer_profile.display_name` is nonempty, also send the trimmed `FullName`.
- When the customer has **no name**, `FullName` is **entirely omitted**, never replaced by the phone or fabricated.
- Marketing SMS opt-in does not control this background directory sync. Legal notice, retention and erasure obligations must be reviewed separately.

## API contract provenance

Extracted from the provider-published `NikSms.Library.NetCore@1.1.0` .NET assembly and cross-checked against the official NikSMS examples:

| Operation | Method and fixed HTTPS endpoint | JSON body (additional to credentials) |
| --- | --- | --- |
| List groups | POST `https://niksms.com/api/v2/contact/group/list` | none |
| List members | POST `https://niksms.com/api/v2/contact/member/list` | `{ "GroupId": 123 }` |
| Create member | POST `https://niksms.com/api/v2/contact/member/create` | `{ "GroupId": 123, "Mobile": "09...", "FullName": "optional" }` |

Every request includes lowercase `username` and `password` in the JSON body, uses `Content-Type: application/json`, and requires a success response with `Status: 4` (`LibOperationResultStatus.Success`). Group and member lists are in `Data`.

**Important:** These are extracted from a published SDK; live provider behavior and specifically **whether the create endpoint accepts omitted `FullName`** must be confirmed with a controlled test before enabling production. Do not invent a name or fall back to phone if it rejects omitted names.

Official docs: https://niksms.com/fa/api-sms/388/contactgrouplist ; https://niksms.com/fa/api-sms/393/contactmemberlist ; https://niksms.com/fa/api-sms/390/contactmembercreate

## Worker configuration (private only)

- `DARO_NIKSMS_CONTACT_SYNC_ENABLED=true` (defaults to `false`)
- `DARO_NIKSMS_USERNAME` — NikSMS webservice username
- `DARO_NIKSMS_PASSWORD` — NikSMS webservice password
- `DARO_NIKSMS_TIMEOUT_MS=4000` — request timeout (500–15000ms)

Set these in the protected **Worker** environment, not the browser or tracked repository. Credentials are sent only to the pinned `https://niksms.com` host. Redirects are denied; error logs do not contain credentials, provider responses, mobile numbers or customer names. The feature remains disabled without an explicit flag.

## Local test with an allowlisted number

The local environment loader reads `.local/worker.env` and `.local/security.env` (both Git-ignored). Configure these values in `.local/worker.env`:

```dotenv
DARO_NIKSMS_CONTACT_SYNC_ENABLED=true
DARO_NIKSMS_USERNAME=YOUR_NIKSMS_WEBSERVICE_USERNAME
DARO_NIKSMS_PASSWORD=YOUR_NIKSMS_WEBSERVICE_PASSWORD
DARO_NIKSMS_TEST_MOBILE=09XXXXXXXXX
DARO_NIKSMS_TIMEOUT_MS=4000
```

Replace the mobile placeholder with **one Iranian mobile that you own or are authorized to test**. Do not commit secrets. In development and test environments, startup fails if NikSMS is enabled without a valid test mobile. The Worker only claims queue rows for that exact mobile; other customers' rows stay untouched. In production, the allowlist is optional so operations can enable it first for a canary.

**Local commands:**

1. Start Docker Desktop and check `pnpm infra:status`. Provision with `pnpm env:init` and `pnpm infra:up` only if required.
2. Apply migrations using `pnpm db:migrate` before testing login.
3. Build the API with `pnpm --filter @daromarket/api build` (and dependencies if necessary).
4. Run a read-only NikSMS connection test: `node scripts/foundation/niksms-local-smoke.mjs`. It validates authentication, group and member-list shape without inserting contacts.
5. To create/check **only the configured test mobile** without a name: `node scripts/foundation/niksms-local-smoke.mjs --create-test-contact`. It checks for duplicates before insertion and omits `FullName`.
6. To exercise OTP-to-queue-to-provider, run `pnpm start:api` and `pnpm start:worker` in separate terminals, then log in with the allowlisted phone. Confirm queue state and provider phonebook; keep the feature disabled when testing ordinary customers.

The smoke command must run in `DARO_ENV=development`; it rejects production. Do not display or share the contents of `.local/worker.env` when reporting diagnostics. The provider's support for omitted `FullName` must be established using a real provider test before rollout.

## Activation gates

1. Apply migration `0068_niksms_contact_sync.js` before deploying the queue-writing API and worker code.
2. Verify the provider account and **exactly one** existing group `دارومارکت`.
3. In an isolated test database and NikSMS test phonebook, verify a missing number **without FullName**, a named number, an existing number, and timeout/rejection/retry. Do not run these tests against real customers.
4. Confirm live response envelope and whether member list is complete (no undisclosed pagination), plus provider-side duplicate handling for concurrent create races.
5. Review privacy notice, third-party processing and remote deletion/erasure policy.
6. Only after the gates pass enable the worker flag. Monitor sync status/retry counts without logging PII.

The public npm `niksms.library.javascript` implementation has unimplemented contact methods, so this implementation uses a first-party HTTP client instead.
