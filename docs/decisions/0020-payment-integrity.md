# 0020 — Provider-neutral payment integrity

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/commerce-data-architecture.md); [version/support evidence](../architecture/technology-research.md).

## Context

Zibal was observed as a checkout label only. Legacy order, reservation, payment/refund semantics and merchant contracts are unknown.

## Decision

First-party Payment/Attempt/Verification/Reconciliation records behind a provider port; durable pending intent before external initiation, trusted verification and guarded atomic effects.

## Alternatives Considered

Permanent Zibal commitment from label evidence; browser-success paid flag; external provider calls inside DB transactions.

## Reasons

PAY-001/002/003 and CHECKOUT-004 require duplicate-safe, auditable purchase outcomes independent of a provider UI. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Unknown/late outcomes require recovery jobs and operator exceptions; local DB cannot atomically commit an external charge.

## Consequences

Bind idempotency/reference/amount/unit/merchant/environment, reconcile duplicates and late success, never fabricate refunds or oversell after expired reservations. No payment implementation or capture.

## Revisit When

Confirmed provider/business contract changes sequencing or reconciliation capabilities; trusted verification and idempotency remain mandatory.

