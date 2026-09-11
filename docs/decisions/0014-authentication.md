# 0014 — First-party sessions and separate identity realms

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/security-architecture.md); [version/support evidence](../architecture/technology-research.md).

## Context

Password/OTP controls were observed but successful legacy authentication and guest policy were not tested.

## Decision

Shared first-party Identity infrastructure, separate customer/staff principal/session realms, PostgreSQL-backed opaque browser sessions.

## Alternatives Considered

Fully separate identity services; hosted identity vendor; browser-only self-contained JWT/localStorage flow.

## Reasons

AUTH-002, ORDER-003 and ADMIN-SEC-001 require immediate revocation and explicit privilege boundaries without assumed provider access. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Daromarket owns secure authentication/recovery engineering and session DB reads.

## Consequences

Admin baseline is a host-only __Host- cookie, Secure/HttpOnly, Path=/, no Domain and SameSite=Strict via same-origin ingress. Phase 03 freezes session-bound CSRF including login, exact Origin checks, restrictive CORS, rotation, logout/revocation, staff audience and audit correlation before UI implementation. See the full security matrix; shared abuse counters and server realm/grant checks remain mandatory. Customer method gated; staff password+MFA recommended.

## Revisit When

Approved federation/SSO requirements, verified regional provider benefits or a concrete threat/lifecycle change justify reviewing the credential adapter and browser transport policy. Any SameSite/cookie/CORS relaxation requires explicit flow/threat evidence and retained CSRF/realm controls; separate deployment alone is not a reason.
