# 0015 — Capability RBAC and audit

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/security-architecture.md); [version/support evidence](../architecture/technology-research.md).

## Context

Private legacy roles were not observed; first-party Admin requires safe publish, price, stock, order and customer operations.

## Decision

Server-enforced granular capabilities with resource/field scope; roles are configurable bundles. Important actions append audit with the mutation.

## Alternatives Considered

Role-name conditionals; frontend-only checks; shared customer/Admin authorization.

## Reasons

ADMIN-SEC/AUDIT/CUST-001 and NFR-SEC-002 require least privilege, revocation and accountable mutations. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Permission catalog/delegation and audit retention need explicit ownership; actual role grants remain business-gated.

## Consequences

Deny by default, prevent self-escalation, validate every bulk/export row, recheck current grants and redact audit data. Authorization remains API-side regardless of Admin deployment. Phase 03 specifies request/correlation/causation propagation across staff session, command, transactional Audit/Outbox and worker; ordinary operators cannot erase audit. Cookie/CSRF/CORS/Origin/session controls are a required API contract, not deferred UI work.

## Revisit When

Approved organizational scopes/approvals require richer policies; role names still cannot replace capabilities.
