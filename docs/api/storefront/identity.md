# Customer identity and account interfaces

All paths append to `/api/v1`. Identity is customer realm only; staff sessions are rejected. Browser write Origin/CSRF applies even to login/pre-auth challenges. I=Idempotency-Key, M=If-Match; schemas/errors/conventions are [shared](../conventions.md). Read/action200, create201. Exact approved channel, guest/migration/address rules and session TTL are Q-CUS-01/02/Q-INF-01 gates; these interfaces do not select an OTP provider or invent passwords.

| Operation ID | Method / path | Auth | Request -> response | Validation / domain errors | Retry |
| --- | --- | --- | --- | --- | --- |
| identity.csrf | GET /identity/csrf | preauth/customer | no body -> CsrfView | issue preauth/session-bound proof, no-store; rate limited | - |
| identity.challenge | POST /identity/challenges | preauth | ChallengeRequest -> ChallengeView | approved channel/purpose, generic response, attempts/abuse limits; PolicyUnresolved | I |
| identity.verify | POST /identity/challenge-verifications | preauth | ChallengeVerify -> SessionView | one-use proof/time/purpose/audience, rotate cookies; AuthenticationRequired/Conflict | I |
| identity.session | GET /identity/session | customer | no body -> SessionView | expiry/revocation/current principal state | - |
| identity.logout | POST /identity/logout | customer | empty object -> `{revoked:true}` | server revoke + clear cookie; replay authorized by bound operation context only | I |
| account.profile.get | GET /account/profile | customer owner | no body -> ProfileView | no credential verifier/contact secret | - |
| account.profile.update | PATCH /account/profile | customer owner | ProfilePatch -> ProfileView | current version, bounded name; no identifier change | IM |
| account.address.list | GET /account/addresses | customer owner | CursorQuery -> CursorPage<AddressView> | active own address book, updatedAtDesc/id | - |
| account.address.create | POST /account/addresses | customer owner | AddressInput -> AddressView | approved geography/required fields; PolicyUnresolved | I |
| account.address.update | PUT /account/addresses/{id} | customer owner | AddressInput -> AddressView | owned/current version, order snapshots untouched | IM |
| account.address.default | POST /account/addresses/{id}/default | customer owner | `{customerVersion:Version}` -> AddressView | If-Match Address and customer version; one active own default | IM |
| account.address.archive | POST /account/addresses/{id}/archive | customer owner | empty object -> AddressView | current version, default cleared under Customer lock, no historical delete | IM |

Logout replay after the cookie is cleared/revoked returns an already-unauthenticated harmless outcome; it cannot replay other authenticated results without current authorization. Login/verification replay never resends a secret cookie to a different pre-auth context; when proof is consumed and original bound context is lost, require fresh authentication. This sensitive-session exception prevents generic stored response replay from becoming a login bypass.

Recovery shares the approved purpose-bound challenge capability but changing verified identifiers/credentials requires an explicit approved recovery proof policy before additional endpoints. Wishlist/comparison/review submission and identity import are later scoped requirements, not silently removed: [Phase 04 entry gates](../../implementation/phase-04-entry.md). No Admin/clinical/user-role concepts are mixed into these customer contracts.
