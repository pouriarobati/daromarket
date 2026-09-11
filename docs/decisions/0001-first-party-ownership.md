# 0001 — First-party commerce ownership

Status: Approved constraint supplied by the project owner.

Recorded: 2026-09-11.

Source: [Original Phase 00 brief](../../references/external/phase-00-request.original.txt).

## Decision

Daromarket will own its Storefront, Backend/API, commerce data model, business/domain layer, and Admin/Backoffice. An off-the-shelf commerce backend or CMS must not be the authoritative commerce system or administration platform.

The supplied constraint excludes Shopify, WooCommerce, Magento, Adobe Commerce, Medusa, Saleor, Strapi, Directus, Payload CMS, Sanity, Contentful, and comparable products in that role.

## Rationale and implications

First-party ownership is an explicit project requirement. Future architecture and technology evaluations must honor it. Daromarket will be responsible for implementing and maintaining its commerce domain and operational administration rather than delegating that responsibility to an authoritative third-party commerce platform.

No replacement stack, database, hosting platform, service topology, or implementation was selected by this Phase 00 decision. The authorized Phase 02 records now select an architecture baseline separately; this ownership constraint remains unchanged.

## Context

The project requires complete first-party commerce and Admin ownership. Legacy software markers do not authorize reuse of an off-the-shelf system of record. Requirement: OWN-001 in [functional requirements](../requirements/functional-requirements.md).

## Alternatives Considered

Hosted commerce platforms, self-hosted commerce frameworks and authoritative CMS/Admin products; all conflict with the supplied ownership constraint even if faster to launch. Infrastructure and focused engineering libraries remain permitted.

## Reasons

Business/domain/data/API/Admin control is an explicit owner requirement, not a technology popularity judgment. It applies before other architecture trade-offs.

## Trade-offs

Daromarket must fund and maintain commerce correctness, secure administration, migrations, operations and integrations rather than outsource them to a commerce core.

## Consequences

The [Phase 02 stack](../architecture/technology-stack.md) uses first-party domain modules with infrastructure libraries only. No excluded platform is selected. Approved status applies to this supplied constraint; newer architecture recommendations do not fabricate separate business/design approval.

## Revisit When

Only the project owner explicitly changes the ownership constraint. Convenience, public legacy markers or a missing business answer are not sufficient reasons.
