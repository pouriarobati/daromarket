# NikSMS address-book synchronization (staged, provider transport not enabled)

Target contact group: `دارومارکت`.

## Backend behavior

- Every successful customer OTP verification (new registration **or** existing-user login) requests synchronization of the verified customer phone. Customer profile updates also request a re-check.
- A best-effort database queue records the task. It is written in a PostgreSQL savepoint so a queue/table error does not roll back a successful login or account update. No NikSMS requests run in a storefront/browser request.
- The background use case looks up the unique target group, reads its **complete** member list, compares normalized Iranian mobile numbers and inserts only when absent.
- If a customer has a `display_name`, use its trimmed/normalized value as NikSMS `FullName`. If the profile has no name, create a contact containing **only the verified mobile**; omit `FullName` entirely (do not use the phone as a placeholder, and do not invent a name). Confirm that the provider accepts omitted `FullName` before enabling the live transport.
- Neither a profile name nor `marketing_consent` is a runtime prerequisite for this address-book synchronization. Only active customer accounts with a valid mobile are eligible.
- Database-backed leases, revision fencing and capped retry/backoff are implemented. Provider-side duplicate prevention is still required to handle concurrent reads/inserts and uncertain create responses.
- NikSMS failures must not interrupt authentication; they are processed out of band. Never log raw contact names, mobile numbers or provider response bodies.

## Provider contract still required

Official NikSMS documentation names `ContactGroupList`, `ContactMemberList` and `ContactMemberCreate`. The public JavaScript SDK distributed as `niksms.library.javascript@0.0.1` has unimplemented contact methods, and the published documentation has not yielded a verifiable HTTP URL/authentication/JSON response contract. **No live NikSMS HTTP adapter has been installed or enabled.** Database queue rows remain pending until a configured and tested worker transport is available.

References: https://niksms.com/fa/api-sms/388/contactgrouplist ; https://niksms.com/fa/api-sms/393/contactmemberlist ; https://niksms.com/fa/api-sms/390/contactmembercreate

## Release prerequisites

1. Obtain and verify the actual HTTPS host, authentication scheme, request/response examples and pagination for all three operations from NikSMS.
2. Implement a server-side HTTP adapter using secret environment variables, allowlisted provider host, bounded timeout, strict response validation, complete pagination, safe logs, and idempotency verification.
3. Wire adapter into the backend worker with a separate enable flag. Test existing contact, missing contact with/without name, NikSMS timeout/error, duplicate race, failed create response and retry recovery against an isolated test phonebook.
4. Update the privacy notice and customer-data erasure workflow to cover a third-party contact directory. Automatic directory synchronization has been defined as independent of the storefront's promotional SMS preference, but legal obligations still apply.
5. Apply migration `0068_niksms_contact_sync.js` before releasing the API/worker. Confirm login works when sync is down or disabled. Do not enable real customer-data transfers in staging.

**Status:** Queue and unit-level member checking have been updated, but the worker adapter and real provider E2E have NOT been verified. Do not merge or declare production-ready on this basis.
