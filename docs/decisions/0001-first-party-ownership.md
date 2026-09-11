# 0001 — First-party commerce ownership

Status: Approved constraint supplied by the project owner.

Recorded: 2026-09-11.

Source: [Original Phase 00 brief](../../references/external/phase-00-request.original.txt).

## Decision

Daromarket will own its Storefront, Backend/API, commerce data model, business/domain layer, and Admin/Backoffice. An off-the-shelf commerce backend or CMS must not be the authoritative commerce system or administration platform.

The supplied constraint excludes Shopify, WooCommerce, Magento, Adobe Commerce, Medusa, Saleor, Strapi, Directus, Payload CMS, Sanity, Contentful, and comparable products in that role.

## Rationale and implications

First-party ownership is an explicit project requirement. Future architecture and technology evaluations must honor it. Daromarket will be responsible for implementing and maintaining its commerce domain and operational administration rather than delegating that responsibility to an authoritative third-party commerce platform.

No replacement stack, database, hosting platform, service topology, or implementation has been selected by this decision. Those choices and their trade-offs remain for later approved work.
