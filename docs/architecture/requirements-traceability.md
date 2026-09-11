# Requirements to architecture

All 97 existing functional/Admin/non-functional requirement IDs are mapped below. Definitions and priorities remain in their original registers; this mapping records design coverage, not business approval or implementation acceptance. The Phase 01 trace tool had omitted the alphanumeric A11Y/I18N IDs; Phase 02 includes them and corrects their missing evidence rows.

Future verification is specified in [fitness rules](fitness-rules.md), [CI gates](deployment-architecture.md) and [Phase 03 input](phase-03-input.md). Every still-unanswered policy question has a [freeze deadline](open-question-impact.md). Could/Later capabilities retain their proposed priority; having an owner does not promote them into launch scope.

| Requirement | Definition | Architecture owner / record | Covered decision / acceptance boundary |
| --- | --- | --- | --- |
| OWN-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](target-architecture.md) | First-party ownership and separated applications |
| STO-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](storefront-seo-architecture.md) | SSR, responsive/accessible Persian delivery; final design gate retained |
| STO-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](storefront-seo-architecture.md) | SSR, responsive/accessible Persian delivery; final design gate retained |
| API-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](api-contracts.md) | Validated, authorized compatible REST contracts |
| API-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](api-contracts.md) | Validated, authorized compatible REST contracts |
| CAT-PROD-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| CAT-VAR-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| CAT-TAX-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| CAT-BRAND-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| CAT-ATTR-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| CAT-MEDIA-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](media-architecture.md) | Quarantine, metadata/relations, lifecycle and ready-state validation |
| CAT-STATE-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| DISC-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](search-cache-jobs.md) | Scoped retrieval, Persian corpus, filters/sort/page and relevance gate |
| DISC-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](search-cache-jobs.md) | Scoped retrieval, Persian corpus, filters/sort/page and relevance gate |
| SEARCH-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](search-cache-jobs.md) | Scoped retrieval, Persian corpus, filters/sort/page and relevance gate |
| SEARCH-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](search-cache-jobs.md) | Scoped retrieval, Persian corpus, filters/sort/page and relevance gate |
| SEARCH-003 | [Requirement](../requirements/functional-requirements.md) | [Architecture](search-cache-jobs.md) | Scoped retrieval, Persian corpus, filters/sort/page and relevance gate |
| SEARCH-004 | [Requirement](../requirements/functional-requirements.md) | [Architecture](search-cache-jobs.md) | Scoped retrieval, Persian corpus, filters/sort/page and relevance gate |
| PRICE-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| PRICE-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| INV-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| INV-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| PROMO-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| PROMO-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| CART-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| CART-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| CART-003 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| CART-004 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| CHECKOUT-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| CHECKOUT-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| CHECKOUT-003 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| CHECKOUT-004 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| ORDER-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| ORDER-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| ORDER-003 | [Requirement](../requirements/functional-requirements.md) | [Architecture](security-architecture.md) | Realm/capability/ownership checks, redacted audit and retention gates |
| PAY-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| PAY-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| PAY-003 | [Requirement](../requirements/functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| AUTH-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](security-architecture.md) | Realm/capability/ownership checks, redacted audit and retention gates |
| AUTH-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](security-architecture.md) | Realm/capability/ownership checks, redacted audit and retention gates |
| CUST-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| CUST-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| REVIEW-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| CONT-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| CONT-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| SEO-URL-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](storefront-seo-architecture.md) | URL/policy ownership, eligibility and UI/schema parity |
| SEO-META-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](storefront-seo-architecture.md) | URL/policy ownership, eligibility and UI/schema parity |
| SEO-DATA-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](storefront-seo-architecture.md) | URL/policy ownership, eligibility and UI/schema parity |
| SEO-MAP-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](storefront-seo-architecture.md) | URL/policy ownership, eligibility and UI/schema parity |
| ANALYTICS-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](search-cache-jobs.md) | Privacy-filtered durable event delivery/retry; provider/scope gate |
| NOTIFY-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](search-cache-jobs.md) | Privacy-filtered durable event delivery/retry; provider/scope gate |
| OPS-001 | [Requirement](../requirements/functional-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| OPS-002 | [Requirement](../requirements/functional-requirements.md) | [Architecture](phase-03-input.md) | Controlled source mapping, migrations and reconciliation before implementation |
| ADMIN-PROD-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| ADMIN-DATA-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| ADMIN-VAR-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| ADMIN-MEDIA-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](media-architecture.md) | Quarantine, metadata/relations, lifecycle and ready-state validation |
| ADMIN-PRICE-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| ADMIN-INV-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| ADMIN-CAT-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| ADMIN-BRAND-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| ADMIN-ATTR-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| ADMIN-ORDER-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](api-contracts.md) | Permissioned operational forms, revisions, bulk operation results |
| ADMIN-ORDER-002 | [Requirement](../requirements/admin-requirements.md) | [Architecture](api-contracts.md) | Permissioned operational forms, revisions, bulk operation results |
| ADMIN-CUST-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](security-architecture.md) | Realm/capability/ownership checks, redacted audit and retention gates |
| ADMIN-SEO-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](storefront-seo-architecture.md) | URL/policy ownership, eligibility and UI/schema parity |
| ADMIN-SEC-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](security-architecture.md) | Realm/capability/ownership checks, redacted audit and retention gates |
| ADMIN-AUDIT-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](security-architecture.md) | Realm/capability/ownership checks, redacted audit and retention gates |
| ADMIN-CONT-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| ADMIN-BULK-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](api-contracts.md) | Permissioned operational forms, revisions, bulk operation results |
| ADMIN-PROMO-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| ADMIN-CONT-002 | [Requirement](../requirements/admin-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| ADMIN-PAY-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| ADMIN-OPS-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| ADMIN-QUALITY-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| ADMIN-WORK-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](api-contracts.md) | Permissioned operational forms, revisions, bulk operation results |
| ADMIN-MERCH-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| ADMIN-MULTI-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](domain-architecture.md) | Named owner/application boundary and business scope/approval gate |
| ADMIN-ANALYTICS-001 | [Requirement](../requirements/admin-requirements.md) | [Architecture](search-cache-jobs.md) | Privacy-filtered durable event delivery/retry; provider/scope gate |
| NFR-SEO-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](deployment-architecture.md) | Measurable performance/availability/observability/recovery and load gates |
| NFR-PERF-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](deployment-architecture.md) | Measurable performance/availability/observability/recovery and load gates |
| NFR-PERF-002 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](deployment-architecture.md) | Measurable performance/availability/observability/recovery and load gates |
| NFR-A11Y-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](storefront-seo-architecture.md) | SSR, responsive/accessible Persian delivery; final design gate retained |
| NFR-SEC-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](security-architecture.md) | Realm/capability/ownership checks, redacted audit and retention gates |
| NFR-SEC-002 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](security-architecture.md) | Realm/capability/ownership checks, redacted audit and retention gates |
| NFR-SEC-003 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](security-architecture.md) | Realm/capability/ownership checks, redacted audit and retention gates |
| NFR-SEC-004 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](security-architecture.md) | Realm/capability/ownership checks, redacted audit and retention gates |
| NFR-AVAIL-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](deployment-architecture.md) | Measurable performance/availability/observability/recovery and load gates |
| NFR-MAINT-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](application-boundaries.md) | Module/import/contract separation and independent releases |
| NFR-SCALE-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](deployment-architecture.md) | Measurable performance/availability/observability/recovery and load gates |
| NFR-OBS-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](deployment-architecture.md) | Measurable performance/availability/observability/recovery and load gates |
| NFR-AUDIT-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](security-architecture.md) | Realm/capability/ownership checks, redacted audit and retention gates |
| NFR-REC-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](deployment-architecture.md) | Measurable performance/availability/observability/recovery and load gates |
| NFR-INT-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| NFR-INT-002 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](commerce-data-architecture.md) | Authoritative exact facts, transaction/state/idempotency rules; policy freeze gates |
| NFR-PRIV-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](security-architecture.md) | Realm/capability/ownership checks, redacted audit and retention gates |
| NFR-I18N-001 | [Requirement](../requirements/non-functional-requirements.md) | [Architecture](storefront-seo-architecture.md) | SSR, responsive/accessible Persian delivery; final design gate retained |

