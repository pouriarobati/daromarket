# Initial conceptual domain map

**Recommendation:** these are likely business responsibilities derived from [capabilities](../business-capabilities.md), current Storefront evidence, and approved first-party ownership. They are not services, database tables, deployment units, or an approved implementation architecture.

```mermaid
flowchart LR
    catalog["Catalog"] --> search["Search"]
    pricing["Pricing"] --> search
    inventory["Inventory"] --> search
    content["Content"] --> search
    catalog --> cart["Cart"]
    pricing --> cart
    promotion["Promotion"] --> cart
    inventory --> checkout["Checkout"]
    cart --> checkout
    customer["Customer"] --> checkout
    identity["Identity"] --> customer
    checkout --> order["Order"]
    order --> payment["Payment"]
    payment --> order
    order --> inventory
    admin["Admin operations"] --> catalog
    admin --> pricing
    admin --> inventory
    admin --> order
    admin --> content
    identity --> admin
    order --> analytics["Analytics"]
    search --> analytics
```

All edges express **proposed business dependencies**. In particular, Order/Payment coordination, stock reservation timing, and analytics event contracts were not observed. The payment-to-order relationship represents evidence reconciliation, not authorization to trust a browser redirect.

| Domain | Responsibility and conceptual relationships |
| --- | --- |
| Catalog | Product identity/content, SKU/variant options, Category hierarchy/membership, Brand, reusable Attributes, ordered Media; supplies public discovery and sellable identities |
| Pricing | Explicit monetary units, selling/comparison prices, effective periods and history; distinct from inventory and editorial publication |
| Inventory | SKU availability, quantities/movements and approved reservation/release rules; warehouse/batch/expiry scope unresolved |
| Promotion | Eligibility, discount effects and consumption rules if approved; visible sale prices alone do not confirm coupon rules |
| Search | Query normalization, result entities, facets/sorting/pagination over approved discoverable data; no search engine selected |
| Cart | Customer/anonymous purchase intent with SKU and quantity, derived pricing and persistence policy |
| Checkout | Validates identity/customer, delivery, totals, availability, and accepted purchase attempt |
| Order | Historical commercial commitment, item/price snapshots, allowed transitions, fulfillment-facing records |
| Payment | Attempts, trusted provider evidence, outcomes, reconciliation/refund boundaries; separate from order lifecycle |
| Customer | Profile, addresses, permitted order access and preferences; guest/merge/migration policies unresolved |
| Identity | Authentication, sessions, staff/customer authorization boundaries; no inferred current RBAC model |
| Content | Articles/guides/help/policies and content-to-commerce links with review responsibility |
| Admin | Authorized operations across domains with auditability; not a competing commerce system of record |
| Analytics | Approved, privacy-aware business/operational measurement; provider and tracking scope unresolved |
| SEO | Cross-domain concern: public identity, URLs, metadata, structured data, indexability and internal linking |
| Fulfillment/notifications | Candidate responsibilities requiring validated delivery and communication rules; not assumed covered merely by a payment result |

A capability can span several domains, and one domain can power several page types. Future architecture should evaluate boundaries using these responsibilities and confirmed rules, then document trade-offs in Phase 02.
