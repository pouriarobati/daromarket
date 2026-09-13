# Phase 04 entry and deferred scope

**Current gate: PASS for Phase 04 entry and first Product vertical-slice contracts after Phase 03.5.** [Ten owner-approved decisions](../requirements/phase-03-5-decision-closure.md) settle single merchant, SKU identity, publish readiness, canonical IRR, stock authority/location and Admin publication capabilities. [All 23 questions](../requirements/open-questions.md#phase-035-disposition) have current classes: none A or B. No fundamental repository/database-tooling/foundation/first-slice decision remains undecidable. PASS is readiness to begin the next authorized task, not evidence of implementation or production launch readiness.

## Entry evidence and work to execute in Phase 04

| Area | Defined contract / execution boundary |
| --- | --- |
| Repository and ownership | unchanged Phase 02 app/module/package boundaries and all20 ADRs; one first-party modular backend, separate Storefront/Admin/API, no Seller abstraction |
| Database tooling and core keys | accepted PostgreSQL/Kysely strategy; conceptual UUID Product/SKU, global SKU code, SKU+StockLocation account, one active logical location, exact IRR MoneyUnit; constraints/index/locking documented, no migrations yet |
| Publication | product-publish-v1: title/route/category/active priced SKU/ready primary Product media/non-archived/domain validity; no positive stock/Brand/custom SEO requirement; independent SaleEligibilityStatus |
| Admin identity/access | staff-session-v1 password+TOTP with controlled provisioning, cookie/CSRF/Origin/current grants and existing40 capability codes; seven configurable role templates, no universal maker/checker |
| Money/tax boundary | exact IRR, centralized TOMAN parsing/display and10 IRR ROUND_HALF_UP; base/sellable prices are valid without an invented final consumer payable or tax exemption |
| Inventory | DB authority, one logical location, whole SKU units, opening/adjustment movement and current availability; reservation timing belongs to Checkout |
| Compatibility execution | execute the [mandatory matrix](../architecture/technology-stack.md#mandatory-phase-04-compatibility-matrix) in Phase 04, record exact accepted versions/lockfile and smoke evidence before feature work; do not silently use latest |
| Technical limits | measure supported media profiles/bounds, search fan-out, request/query/lease and auth/rate budgets during foundation; reject unsupported heavy operations instead of assuming a performance guarantee |
| Separate visual input | approved final designs still unavailable; final Design System/pixel-level Storefront/Admin implementation waits for source intake; API/data/foundation work can proceed |

Controlled foundation reference provisioning establishes only semantic reference data (IRR unit, one logical stock location, permission catalog and selected configured roles); explicit staff provisioning is a separate workflow. It creates no fake products, physical warehouses, tax rates or default all-powerful account. These are future tasks, not actions performed in this closure.

## Deferred questions and disabled features

| Class | Concrete gate / affected work |
| --- | --- |
| C: Checkout/Order/Payment | Q-INV-02 reservation/backorder/commit, Q-PRI-01 tax/accounting/provider-unit remainder, Q-PAY-01/02 provider/refund/transition rules, Q-FUL-01 shipping/address, Q-CUS-01/02 guest/customer identity/continuity; preserve ports and integrity invariants, do not activate dependent workflows |
| D: production launch | Q-COM-01 legal class policy, Q-INV-01 lot/expiry/recall needs, Q-FUL-02 returns/delivery handling, Q-SEO-01/02 URL/indexability mapping, Q-CON-01 approved content/legal ownership, Q-INF-01 SLO/retention/geography/recovery and Q-INF-02 controlled migration source evidence |
| E: later features | Q-CAT-01 import/barcode/fractional refinements, Q-PRI-02 promotions/schedules/margins, Q-ADM-02 bulk/moderation and Q-CON-02 locale/scheduling/merchandising; marketplace and multi-location allocation require later scope/architecture review |
| F: informational/resolved | Q-COM-02, Q-CAT-02, Q-ADM-01 resolved; Q-INF-03 legacy interactive fidelity unverified |

Deferred Must requirements are preserved in the97 unchanged definitions and trace, not deleted. Runtime acceptance requires the [contract cases](../testing/phase-03-5-contract-cases.md), actual SQL/authorization/concurrency/media verification and the established compatibility checks once authorized. This task creates no manifests/scaffolds/dependencies/migrations/runtime and does not start Phase 04. All Phase 02 ADRs remain unchanged; no superseding ADR is necessary.
