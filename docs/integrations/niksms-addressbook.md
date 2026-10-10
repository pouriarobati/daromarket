# NikSMS address-book sync (not yet production-enabled)

Target group: `دارومارکت`. Verified methods in official documentation: `ContactGroupList`, `ContactMemberList`, `ContactMemberCreate`.

- A successful customer OTP verification and a profile update atomically enqueue a record in `niksms_contact_sync`.
- Worker use case checks group uniqueness, normalizes mobile numbers, checks membership, and only inserts absent numbers with `display_name` mapped to NikSMS `FullName`.
- Empty name and `marketing_consent=false` are explicitly skipped until account changes. No guessed family names are used.
- Multiple retries, fixed error codes, lease fencing and idempotent checking are implemented. Provider-side uniqueness must still be verified for concurrency races.
- No real data has been sent. The background worker is not wired to a network adapter until the request/response contract is verified.

**Blocker**: The linked NikSMS JavaScript examples reference package `niksms`, which is not published on npm; the published `niksms.library.javascript@0.0.1` package has `Not Implemented` contact methods. Official examples disclose field names but not a verified HTTP transport contract.

Upstream: https://niksms.com/fa/api-sms/388/contactgrouplist ; https://niksms.com/fa/api-sms/393/contactmemberlist ; https://niksms.com/fa/api-sms/390/contactmembercreate

## Release gates

1. Obtain actual HTTPS API URL, authentication and JSON examples for all three methods from NikSMS.
2. Implement and contract-test a first-party HTTP adapter with strict NikSMS host allowlist, timeouts and safe logs.
3. Review privacy notice, marketing opt-in and contact deletion/erasure requirements. Currently opt-out stops further writes but does not remove previously synced remote contacts; implement and verify remote deletion before production enablement.
4. Stage with strictly allowlisted test contacts, never automatically send real customer PII in staging.
5. Apply migration 0068 before deploying the changed login/profile API; perform E2E checks and enable the worker only when validated.
