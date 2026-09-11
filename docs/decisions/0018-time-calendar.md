# 0018 — UTC and explicit Persian calendar boundaries

Status: Accepted Phase 02 architecture baseline with subsequent review hardening; not business-policy, final-design, exact-version or deployment approval.

Date: 2026-09-11. Detail and requirement links: [architecture document](../architecture/commerce-data-architecture.md); [version/support evidence](../architecture/technology-research.md).

## Context

SEO-SD-001 observed priceValidUntil=1406-10-10, potentially a display-calendar leak. Business dates and instants have different meaning.

## Decision

UTC authoritative instants with explicit offsets, named business zones and explicit Jalali input/display conversion; date-only values remain distinct.

## Alternatives Considered

Store Jalali display strings as timestamps; hardcode Tehran offset; treat all dates as midnight UTC.

## Reasons

SEO-DATA-001, NFR-I18N-001 and PRICE-002 require consistent machine dates and expiration behavior. Definitions: [functional requirements](../requirements/functional-requirements.md), [Admin requirements](../requirements/admin-requirements.md), [non-functional requirements](../requirements/non-functional-requirements.md).

## Trade-offs

Conversion/zone/precision fixtures and clear cutoff policy are required; uncertain legacy values need quarantine.

## Consequences

Use inclusive-start/exclusive-end instants, one evaluation clock and no invented offer validity date. Keep original calendar provenance where necessary.

## Revisit When

Business requirements introduce a new calendar/date precision or zone; UTC instant authority remains unless a specific domain exception is documented.

