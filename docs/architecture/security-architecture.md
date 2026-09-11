# Security, identity, authorization and audit

Phase 02 baseline; requirements AUTH-001/002, ORDER-003, ADMIN-SEC/AUDIT/CUST-001, NFR-SEC-001–004, NFR-PRIV-001, NFR-AUDIT-001. Controls below are future requirements, not a certification or proof that the old site is secure. Threat boundaries: internet clients, staff browsers, uploaded bytes, provider callbacks, build/dependency supply chain and private infrastructure.

## First-party authentication

Choose shared Identity infrastructure with **logically separate customer and staff principal/credential/session realms**. A person may have both but there is no automatic privilege inheritance or email/phone-based realm merge. Staff enrollment is invitation/controlled provisioning, never public registration. Customer profile is separate from credential storage. This reduces duplicate security plumbing while making session audience and authorization explicit; fully separate identity services add operational cost without an evidenced requirement.

Use high-entropy opaque session tokens in Secure, HttpOnly, host-only cookies with Path=/ and explicit SameSite policy. Persist only token digest plus realm, principal, authentication strength, creation/idle/absolute expiry and revocation state in PostgreSQL. Rotate after login/elevation/recovery; revoke on logout, credential reset, staff disable and suspicious compromise. Check active session and current permission version on every sensitive request; no long-lived self-contained browser JWT makes revoked grants live until expiry. Never put tokens in localStorage, URL query strings or application logs. [OWASP session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

Browser API requests use same-origin `/api/v1` ingress on Storefront and Admin hosts. Admin ingress exposes staff endpoints; public ingress rejects staff routes as defense in depth, and API realm/capability checks still apply. Strip spoofed forwarding/identity headers; only trusted ingress may assert original host/scheme. SSR forwards only the appropriate customer cookie to an allowlisted internal API, never to arbitrary external hosts. Staff sessions are not accepted on customer routes and vice versa. Payment return GET need not possess a session to trigger verification; displaying private order detail still requires ownership proof.

Customer login method is not business-confirmed: support credential/challenge ports for phone OTP and optional password/email recovery, with no silent assumption that all observed affordances are launch requirements. Normalize Iranian mobile numbers to a validated canonical form while preserving display intent; verify contact ownership before binding. Changing verified contact requires reauthentication and explicit account-linking rules. Recovery responses avoid account enumeration. Guest checkout policy remains Q-CUS-01, independent from anonymous cart capability.

Recommend password plus TOTP MFA for all staff at launch, with hashed one-time recovery codes and controlled recovery; phishing-resistant WebAuthn can replace/extend MFA after operator readiness testing. Never use SMS-only staff authentication as an assumed requirement. Use maintained cryptographic primitives, salted memory-hard password hashing (Argon2id), cost calibrated on deployment hardware, and no homemade crypto. MFA seeds need encryption at rest with a separately managed key because verification needs the secret. Library selection/pinning occurs before authentication implementation; the architecture does not claim Node crypto supplies Argon2 on every runtime. [OWASP authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).

OTP challenges have cryptographically generated proofs, purpose/realm/contact binding, short expiry, attempt limit and atomic single use; store a keyed digest so low-entropy codes cannot be brute-forced offline from a simple hash. Enforce resend cooldown, rolling contact/account/IP/device limits, provider spend ceilings and progressive throttling in authoritative shared state. Never log codes or message bodies. Exact session/OTP/lockout durations and limits are configurable recommendations to validate in Phase 03, not invented business facts. Persistent counters use PostgreSQL at MVP; ingress limits handle volumetric abuse. Database/permission failure must not grant access.

## Admin browser-to-API contract: Phase 03 prerequisite

Independent deployment does not require a cross-origin browser API. Retain the selected topology: browser → Admin HTTPS origin → same-origin `/api/v1/admin` ingress → independently deployed API. Backend authorization is mandatory regardless of ingress routing. Phase 03 authentication/OpenAPI design must specify and test the following before contract freeze, not defer it until UI implementation:

| Boundary | Required initial contract / Phase 03 acceptance |
| --- | --- |
| Session mechanism and audience | PostgreSQL-backed opaque staff session, separate staff principal/credential/session realm, bound to Admin audience/environment; customer sessions cannot authorize any staff operation |
| Cookie scope | Staff cookie uses a distinct `__Host-` name, Secure, HttpOnly, Path=/, **no Domain attribute**, and **SameSite=Strict** at the Admin host; it is never shared with Storefront or a sibling API hostname |
| SameSite behavior | Strict is the baseline for staff. Test entry from external links and expired sessions; legitimate flows reauthenticate/reload at Admin as needed. Cross-site federation is not selected; any justified relaxation needs a reviewed threat/flow contract and retained CSRF controls |
| CSRF | For every cookie-authenticated unsafe request, require a cryptographically random server-validated synchronizer token bound to the current staff session and sent in a custom header. Bind login to a short-lived pre-authentication context/token too. Rotate the CSRF binding when the session rotates; invalidate on logout/revocation. Missing/invalid token fails closed; no token in a URL or log |
| Origin validation | Compare the exact scheme/host/port against the configured Admin origin for unsafe browser requests, including login, logout and upload authorization. Reject absent, `null`, malformed or unapproved Origin; sibling subdomains being same-site is insufficient. Callback exceptions are dedicated provider endpoints with their own trust contract, never staff endpoint exemptions |
| CORS | No cross-origin credentialed Admin API access in the baseline; do not emit permissive CORS headers or reflect arbitrary origins. Same-origin ingress needs no CORS allowance. Reject unapproved cross-origin preflights; CORS does not replace authorization or server Origin checks. Any future exception must explicitly allowlist exact origins/methods/headers, prohibit wildcard credentials, and pass a separate threat review |
| Ingress trust | Only configured trusted ingress may supply original host/scheme; strip client-supplied forwarding/identity headers. Backend validates the staff realm/audience and origin independently; a directly reached API is not a bypass |
| Rotation | Issue a new token after successful login, MFA elevation, recovery or other authentication-strength change; retire the old session token atomically so fixation/replay fails. Phase 03 specifies idle/absolute expiry and concurrent-session behavior |
| Logout/revocation | CSRF-protected logout revokes the server record and clears the exact cookie scope; stolen old tokens remain invalid. Staff disable/reset/security revocation invalidate relevant sessions; current grant revision is checked on every privileged operation, including delayed discretionary work |
| RBAC | Deny by default, check capability plus resource/field/workflow scope server-side. Client capability hints grant no authority; reject cross-realm sessions, stale grants, unauthorized bulk rows and mass-assignment fields |
| Audit correlation | Server validates/generates request ID; audit actor, resource, request/correlation and causation IDs accompany command and outbox. Successful important mutations and audit commit together; denied requests produce redacted security events without claiming a mutation occurred |

CSRF tokens can be delivered through an authenticated no-store same-origin endpoint and held only as interaction state; browser code never receives the HttpOnly session token. Phase 03 must define endpoint/header names, session and challenge durations, rejection codes, cookie-clearing behavior and origin configuration per environment. Numeric policy values and role assignments remain Q-ADM-01/identity design gates; the security mechanisms above are not optional defaults.

Required negative cases include sibling-origin CSRF, absent Origin, forged forwarding headers, failed preflight, missing/stale CSRF token, session fixation, post-logout replay, disabled staff, customer-cookie substitution and API calls made without the UI. Cookie-auth mutations remain protected even if browsers block a cross-origin response. [API contract ownership](api-contracts.md) must reference this matrix and expose safe 401/403/error behavior without account or token leakage.

## Capability authorization

Model Permission (stable code), Role (named bundle), StaffRoleAssignment (scope/validity), and grant revision. Authorization evaluates authenticated staff realm + active session + required capability + resource/field scope + workflow preconditions. Role names never determine code behavior. Deny by default, check every server operation including bulk rows, exports, jobs and nested resources; customer endpoints additionally enforce ownership. A hidden button is not a security control.

| Proposed role bundle | Example capabilities | Restrictions / approval |
| --- | --- | --- |
| Catalog Manager | catalog.product.read/create/update/publish, category.manage, brand.manage, attribute.manage, media.upload | Publication may be separately assigned; no price/stock/role writes by default |
| Pricing Manager | pricing.read/update, promotion.manage if approved | Explicit units and audited reason; no inventory or paid-state write |
| Inventory Manager | inventory.read/adjust/reconcile | Movement operation and reason, not direct quantity overwrite |
| Order Operator | order.read/transition, fulfillment.update | Only approved transitions; no unverified payment success |
| Customer Support | customer.read.limited, order.read.limited | Minimum fields; export/impersonation excluded by default |
| Content/SEO Manager | content.read/update/publish, seo.read/update, redirect.manage | Reviewed publication and route impact; no injected scripts |
| Administrator | staff.read/manage, operational role assignment within delegation scope | Cannot assign capabilities beyond delegation or bypass audit |
| Super Administrator | role.manage, permission.assign, audited emergency administration | Named account, step-up MFA, limited use; no universal unaudited bypass |

These bundles are **Recommendations pending Q-ADM-01**, not approved staff grants. Financial reconciliation/refund, customer export and audit export have separate capabilities. Prevent self-escalation and removal of the final authorized recovery administrator; sensitive grant changes require recent MFA, explicit delegation scope and an approved second-review policy where required. Emergency access is separately recorded/reviewed. Disabling a staff user or changing grants atomically increments/revokes authorization state. Worker intents record actor/cause and re-check permission for delayed discretionary actions; already committed financial reconciliation proceeds under a narrowly defined system capability rather than losing correctness when a staff member logs out.

UI receives current capabilities to show available operations and explains denied/stale sessions; API returns safe 401/403/404 errors. Form field allowlists stop mass assignment of roles, owner IDs, price and status. Tests cover every permission both granted and denied, direct API bypass and cross-customer/staff boundaries.

## Append-oriented audit

Audit publication/archival, price changes, inventory adjustments, order transitions, SEO slug and redirect changes, roles/permissions and staff creation/disable/reset. Also record sensitive customer reads/exports and authorized manual payment reconciliation. Each event has immutable ID, actor realm/ID (or system identity and originating actor), action, resource type/ID, whitelisted before/after diff, UTC timestamp, request/correlation/causation IDs and reason where required. Require reasons for stock adjustments, financial exceptions, forced order transitions, URL retirement and privilege changes.

Required mutation audits append in the same PostgreSQL transaction as the action. Ordinary runtime credentials may insert through the audit interface but cannot UPDATE/DELETE historical events; audit readers have restricted search/export access. Partition/retention maintenance uses separate controlled credentials and approved policy. Audit is not the application log, and logging failure cannot substitute for a missing transactional audit record. Denied requests are security events, with no implication of a successful change.

Database administrators can technically alter storage: append-only application permissions do not prove absolute immutability. Export signed/hash-linked audit batches to separately controlled versioned/retention-protected storage when operational retention is approved, and verify continuity during restore. Tamper detection is a defense, not a compliance certification. Never store passwords, OTPs, session tokens, signing keys, full payment credentials, signed upload URLs or indiscriminate customer snapshots in audit diffs.

## Baseline controls

| Risk | Architecture control / required verification |
| --- | --- |
| CSRF | SameSite plus server-validated CSRF token and Origin checks for cookie-auth mutations, including login/upload authorization; GET does not mutate. Callback exemptions only on dedicated endpoints with provider verification |
| XSS / content | React escaping, allowlisted rich-text sanitizer, safe URL schemes and JSON-LD serialization; restrictive CSP, no unreviewed HTML/script fields |
| SQL injection | Parameterized Kysely/raw SQL values, allowlisted identifiers/sorts, schema validation; no query-string-to-SQL passthrough |
| Uploads / SSRF | Private quarantine, pinned object version, byte/pixel/time quotas and re-encode; no arbitrary URL fetch; see Media architecture |
| Brute force / abuse | Shared challenge/session attempt limits and edge limits, bounded search/tracking/query cost; generic recovery responses; alert on provider spend |
| Secrets | Environment-scoped secret delivery, least privilege, rotation and secret scans; no secrets in repo/build args/public env variables/browser bundles |
| Transport / Admin | TLS end-to-end where trust boundary requires, HTTPS-only redirects, private DB/telemetry, restrictive Admin origin; network allowlist/VPN optional defense, not authorization replacement |
| Payment callbacks | Small payload/time limits, merchant/provider verification, replay dedupe, amount/reference checks; never trust redirect query or IP allowlist alone |
| PII | Minimum required fields, owner/field authorization, encrypted backups/storage, restricted exports and retention/deletion policy; no production PII in ordinary tests |
| Headers | CSP, frame-ancestors, nosniff, safe Referrer-Policy, permissions policy and HSTS after HTTPS/subdomain readiness; no permissive credentialed CORS |
| Dependency supply chain | Pinned lockfile/images, reviewed lifecycle scripts, provenance/vulnerability checks, supported stable branches and urgent security updates |

See [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) and [upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html). Controls must be verified with negative integration/API/E2E tests and isolated upload/payment adversarial fixtures; no production security testing is authorized here. Retention, permitted sales, regulated review and staff policy need business answers; no legal compliance claim is made.
