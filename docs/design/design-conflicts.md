# Design conflict register

## Recovered-source conflict filtering — Phase 06A.2

R01 is now available; the historical claim of no assessable source below applies only to original Phase 06A. Source locators refer to [recovered specification](../../references/design/spec/daromarket-redesign-project-definition.md). Exclusion means the archival text remains preserved but is not an implementation instruction.

| ID | Historical recommendation / locator | Conflict / current authority | Disposition / severity |
| --- | --- | --- | --- |
| C06-01 | Medusa v2 commerce, Payload CMS, Vendure alternative, WooCommerce fallback; custom commerce rejected (§1/11/12/19) | Approved first-party ownership and validated API/Admin/domain implementation | Excluded, Critical. No Medusa/Payload/Vendure/WooCommerce/Shopify/Magento or comparable authoritative commerce/CMS platform introduced; [ADR-0001](../decisions/0001-first-party-ownership.md) |
| C06-02 | OpenSearch Persian engine and Redis sessions/cache/locks/queue (§1/11/12/18) | PostgreSQL Persian retrieval and authoritative hydration; PostgreSQL staff sessions; transactional Outbox → pg-boss; no evidence for extra clusters | Excluded, High. Retain current owners/artifact; Search UX can be retained independently |
| C06-03 | Cached mutable Catalog/content at Storefront (§12) | Current no-store commerce and one response snapshot for UI/metadata/schema | Excluded, Critical. Immutable Media assets only are cross-request cached |
| C06-04 | apps/commerce, apps/cms, packages/ui/contracts/config; choose patch versions at kickoff (§11/12) | Only apps/api/storefront/admin; API/worker identical artifact; api-contracts/api-client/tooling; exact frozen pins validated | Excluded, High. No rename/new package/dependency or version upgrade implied by design |
| C06-05 | Product unavailable ranked lower; experiment with only-in-stock default; incomplete records not published (§10, WEB-04, DATA-07) | product-publish-v1 allows zero/unknown Inventory and optional Brand/custom SEO; current server sort/total are authoritative | Conditional/deferred, High. Keep all published discovery by default; no client filtering/reordering or new publication blocker |
| C06-06 | Mandatory pharmacist review chain, expired health content publication rules (§7/13, PDP-03/04, OPS-01) | DC35-10 has no universal maker/checker; V1 review optional; Q-CON-01 production qualified-content policy remains gated | Filtered, High. Preserve attribution/approved-text presentation requirements but do not assert existing review or add backend blockers; new health modules need governed data |
| C06-07 | UI Toman, integer IRR naming convention (§13, PDP-02) | Canonical/API money remains exact IRR; user-facing presentation is Toman; centralized exact conversion and once-only Pricing rounding; payable null | Confirmed by [06D.0 human correction](../implementation/phase-06d0-correction.original.txt), High. Backend-only formatter is a mandatory 06D presentation utility prerequisite, not grounds to ship public IRR. No field/schema rename, float money math, invented final total or Offer |
| C06-08 | Facet indexability depends on minimum meaningful inventory; broad redirect/retirement suggestions (§5/15) | Current SEO owns curated allowlist, canonical/noindex and migration decisions; zero stock is not automatic deindexing | Filtered, High. No new stock threshold, redirects, retirement or robots policy from design |
| C06-09 | Full cart/checkout/customer OTP/payment/reviews/wishlist/compare/stock alerts (§10/17) | Explicitly outside current runtime scope; staff realm differs from customer identity | Deferred, High. Define relevant future presentation slots only; no purchase/customer implementation or staff-auth replacement |
| C06-10 | Multi-warehouse readiness, alternative stock truth, provider choices and launch targets (§1/14/20) | Single merchant/one active logical stock location/DB truth; production policies and measured SLOs have separate gates | Excluded as new approval, High. No Seller abstraction, location expansion, provider activation, launch deadline or achieved performance claim |
| C06-11 | Storybook/tool-specific visual harness (DES-06) | No new tools/dependencies authorized; existing pinned test tooling | Retain state/baseline intent, Medium. Evaluate existing harness first; no automatic Storybook install |

These dispositions preserve UX direction without reopening architecture ADRs. The [canonical principles](canonical-design-principles.md) trace retained requirements, while [API mapping](api-ui-mapping.md) identifies data that is not yet implemented. No new legal, medical, provider or deployment decision is made here.

## Historical Phase 06A conflict intake

**Evidenced final-design conflicts: 0. Review completeness: blocked by Missing final sources.** This is not evidence that designs are compatible. The [manifest](design-manifest.md) contains no approved target asset, so no conflict, severity or required design adjustment can honestly be attributed to one.

| ID | Design Evidence | Existing Technical / Business Decision | Conflict | Severity | Recommendation | Requires |
| --- | --- | --- | --- | --- | --- | --- |
| None | Missing approved visual sources | [Owner/API mapping](domain-ui-mapping.md) and approved decisions retained | Not assessable | Not assigned | Review actual assets on intake | none in this phase; source intake required |

On intake assign an ID only to an evidenced discrepancy, with asset/frame/component, observable implication, exact decision/source, consequence, Critical/High/Medium/Low severity, recommendation and required design adjustment/business decision/implementation adjustment/none. Distinguish a static screenshot that merely groups fields from an actual instruction to combine owner commands.

Review questions, **not recorded conflicts**: does a design relabel IRR as Toman, imply purchasability/final tax, replace Inventory adjustment with Product stock editing, bypass publication readiness/current grants, expose unsanitized media, derive price from Search, or hide crawlable essential content? Preserve backend behavior and document the discrepancy if actual evidence appears. Current functional UI limitations are recorded in [current vs target](current-vs-target-ui.md), not mislabeled as design conflicts.
