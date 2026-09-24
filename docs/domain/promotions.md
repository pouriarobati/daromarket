# Promotion boundary

Trace PRICE-002, CART-002 and open Q-PRI-02. Pricing owns base/comparison prices; Promotion owns optional eligibility rules and discount effects; Checkout owns evaluation orchestration. A comparison price is not a promotion and a manual base-price edit remains an audited Pricing command.

MVP contract is EvaluateDiscounts with immutable SKU/unit prices, quantities, customer eligibility facts, evaluation time and candidate coupon reference. Return a versioned DiscountResult: rule IDs/revisions, eligible bases, exact line allocations, total, reasons and expiry. No hidden client arithmetic; the sum of allocations must equal total, each is nonnegative and cannot exceed its base. The same input and policy version yields the same result. Allocation remainder ordering and stacking/tax treatment are Finance gates. With promotions explicitly disabled by approved launch scope, result can be empty; unresolved scope cannot silently assert coupons work.

PromotionDefinition is a **later/gated** root for rule type, bounded parameters, effective interval and active/retired status. RedemptionHold would own idempotent reserve/consume/release of a finite redemption limit; enforce uniqueness per approved eligibility key and lock its counter if such limits are approved. These are concepts, not required MVP tables or a generic rule engine. No speculative conditions in arbitrary executable JSON. CRUD/coupon endpoints are deferred until Q-PRI-02 provides exact rules.

Promotion reads supplied immutable facts, never calls Pricing repositories or mutates Cart/Order. Accepted DiscountResult is copied into Quote/Order snapshots. Checkout re-evaluates and rejects changed effects before order creation. Later limited-redemption mutations would join the same local transaction and emit a specifically approved event; none is invented now. Queries expose eligibility explanation without customer secrets. Admin launch scope and permissions remain explicit in the [permission catalog](../security/admin-permissions.md).

## DaroTime V1 policy

DaroTime is the consumer-facing, time-bounded campaign type implemented by Promotion. It targets explicit SKUs and supports percentage or fixed-amount effects. Persisted and API money remain exact IRR; Admin accepts Toman input only through the centralized money boundary.

Eligibility at evaluation time requires: campaign status `active`, `starts_at <= evaluatedAt < ends_at`, an explicit SKU assignment, and a valid current selling price supplied by the caller. Draft, retired, not-yet-started and expired campaigns never affect Storefront output.

DaroTime V1 is **non-stacking**. If several eligible campaigns target the same SKU, Promotion chooses exactly one winner: lowest effective selling price; if equal, earliest campaign end; if still equal, lexical promotion UUID. This makes evaluation deterministic without introducing a manual priority field before a business need exists.

A promotion effect can never produce zero/negative payable value or increase the base selling price. Such a candidate is ignored for that evaluation. Pricing history remains unchanged; Storefront receives the selected effect separately from base/comparison price.

A draft whose end time has already passed cannot be activated. Retired campaigns are immutable. Every create, edit, activation and retirement remains version-checked, revisioned and audited.

V1 deliberately does not include coupons, basket rules, customer segmentation, category/brand dynamic targeting, redemption limits, combinability groups or arbitrary JSON rule execution. Those require explicit business contracts before schema/API expansion.
