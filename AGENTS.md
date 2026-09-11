# Daromarket agent instructions

## Project Quality

This is a production-grade commerce platform, not a prototype. Inspect existing files and approved decisions before changing anything. Preserve useful content and existing behavior; prefer small, reviewable changes. This repository concerns Daromarket commerce, not a clinic or therapy booking platform.

## Current phase

Read and update [project status](docs/project-status.md) as phases advance. Phase 00 prepares sources and documentation only. Until authorized in a later task, do not select or install a stack, initialize application manifests, create application directories, scaffold applications, implement UI/APIs/authentication, create database schemas, or generate mock products. Current-site discovery and crawling belong to Phase 01.

## First-party ownership

Daromarket owns its backend, business logic, commerce data, APIs, and Admin/Backoffice. Do not introduce an off-the-shelf commerce/CMS platform as the system of record or authoritative administration platform.

This excludes Shopify, WooCommerce, Magento, Adobe Commerce, Medusa, Saleor, Strapi, Directus, Payload CMS, Sanity, Contentful, and comparable products in that role. See the [approved ownership constraint](docs/decisions/0001-first-party-ownership.md).

## Design

Approved design references are the visual source of truth. Do not casually redesign approved UI. Follow the [source-of-truth policy](docs/design/source-of-truth.md), maintain the [manifest](docs/design/design-manifest.md) and [coverage](docs/design/coverage.md), and preserve original design bytes and filename traceability. Never fabricate missing design sources or claim unverified approval. Keep Admin design coverage separate from Storefront coverage.

## Architecture

Do not select architecture based solely on trends. Avoid unnecessary microservices; evaluate a modular monolith before distributed architectures. This is evaluation guidance, not an approved architecture selection. Do not add technology-stack details that have not been approved.

## Domains

Future architecture must explicitly consider:

- Catalog
- Product
- SKU/Variant
- Category
- Brand
- Search
- Pricing
- Inventory
- Promotion
- Cart
- Checkout
- Order
- Payment
- Customer
- Authentication
- Content
- Admin
- Analytics

## SEO

SEO is an architectural requirement. Existing valuable URLs must not be changed casually. Document observed URL behavior and migration requirements before proposing changes.

## Performance

Core Web Vitals and application performance are first-class requirements. Define and validate measurable requirements during the appropriate phase.

## Security

Consider authentication, authorization, RBAC, input validation, rate limiting, and auditability throughout implementation. Keep Admin privileges separate from customer flows and enforce least privilege. Never commit credentials or log sensitive authentication, personal, or payment data. Use local secret configuration; do not invent stack-specific environment variables before technology selection. Do not implement real payment capture without explicit authorization.

## No Mock Production Architecture

Mock data may eventually exist only in controlled development/test fixtures. Production behavior must not depend on fake product arrays or fake APIs. Do not create mock commerce implementation during repository preparation.

## Change discipline

Before consequential architectural changes, check existing project decisions, document the reason, and document trade-offs. Preserve source assets, avoid destructive data changes, and do not configure remotes without authorization.

Distinguish Confirmed, Observed, Inferred, and Unknown information. Use approved decisions, approved final visual designs, documented business requirements, observed existing-site behavior, then explicit assumptions as the source hierarchy.

After changes, report files modified, relevant verification, assumptions, and risks. Run checks appropriate to the change; documentation-only work does not require installing an application toolchain. Keep documentation links valid and project status current.
