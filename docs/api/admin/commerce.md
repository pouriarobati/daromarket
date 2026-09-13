# Admin price, stock, order and customer operations

Prefix `/api/v1/admin`; all require staff session, listed capabilities and field/resource checks. Writes require CSRF/Origin, Audit and I=Idempotency-Key; M=If-Match named root. [Conventions](../conventions.md), [schemas](../schemas.md) and common [errors](../errors.md) are inherited. Create201, reads/edits200, queued verification202. These contracts do not enable unresolved tax, reservation, payment or fulfillment policies; base pricing and inventory account/adjustment contracts are resolved.

| Operation ID | Method / path | Permission | Request -> response | Validation / domain errors | Retry |
| --- | --- | --- | --- | --- | --- |
| admin.pricing.policy | GET /pricing-policy | pricing.read | empty -> PricingPolicyView | fixed canonical IRR/input-unit/rounding contract; tax not calculated explicitly | - |
| admin.inventory.locations | GET /stock-locations | inventory.read | CursorQuery -> CursorPage<StockLocationView> | one active logical location; codeAsc/id | - |
| admin.inventory.create | POST /inventory-accounts | inventory.adjust | InventoryAccountCreate -> InventoryBalance | unique SKU/location, non-archived SKU/active location, opening movement; Conflict | I |
| admin.price.current | GET /skus/{id}/price | pricing.read | ID -> PriceCurrent | explicit current unit/time; canonical IRR; taxStatus not_calculated is not an error | - |
| admin.price.create | POST /skus/{id}/price-timelines | pricing.change | PriceTimelineWrite -> PriceCurrent | first timeline only, unique SKU with canonical IRR unit; consumer-price-v1 exact parse/round/range/interval validation; Conflict | I |
| admin.price.change | PUT /price-timelines/{id} | pricing.change | PriceTimelineWrite -> PriceCurrent | If-Match timeline; immutable full revision; Conflict | IM |
| admin.price.history | GET /price-timelines/{id}/revisions | pricing.read | CursorQuery -> CursorPage<PriceRevision> | revisionNumberDesc/id, bounded periods | - |
| admin.inventory.read | GET /skus/{id}/inventory | inventory.read | CursorQuery -> CursorPage<InventoryBalance> | unique SKU/location balances, whole units, DB authority | - |
| admin.inventory.adjust | POST /inventory-accounts/{id}/adjustments | inventory.adjust | InventoryAdjust -> InventoryBalance | account version/whole units/reason; InventoryUnavailable/Conflict | IM |
| admin.inventory.movements | GET /inventory-accounts/{id}/movements | inventory.read | HistoryFilter -> CursorPage<InventoryMovement> | recordedAtDesc/id; source fields filtered | - |
| admin.order.list | GET /orders | order.read | OrderFilter -> CursorPage<OrderAdmin> | allowlisted operational queues/fields | - |
| admin.order.get | GET /orders/{id} | order.read | ID -> OrderAdmin | safe historical snapshot; customer PII separately authorized | - |
| admin.order.transitions | GET /orders/{id}/allowed-transitions | order.read | ID -> `{orderId,version,operations:Code[],policyIssues:Code[]}` | advisory current permission/policy/state | - |
| admin.order.transition | POST /orders/{id}/transitions | order.transition | OrderTransitionRequest -> OrderAdmin | exact allowed transition/evidence; InvalidStateTransition/PolicyUnresolved | IM |
| admin.order.history | GET /orders/{id}/history | order.read | CursorQuery -> CursorPage<OrderHistoryView> | OrderTransition safe action/state view, not general audit log access | - |
| admin.payment.get | GET /payments/{id} | payment.read | ID -> PaymentView | sanitized evidence summary, no gateway secrets | - |
| admin.payment.cases | GET /payment-reconciliation-cases | payment.read | CursorQuery plus state? -> CursorPage<ReconciliationCase> | updatedAtDesc/id; authorized exceptions | - |
| admin.payment.reverify | POST /payments/{id}/reverify | payment.reconcile | ReconcileRequest -> Pending (202) | If-Match Payment agrees body version; approved adapter; PaymentOutcomeUnknown/PolicyUnresolved | IM |
| admin.customer.search | GET /customers | customer.read | CursorQuery plus identifier? or name? -> CursorPage<CustomerSupport> | one bounded criterion, exact normalized verified identifier or approved name search; sensitive read audited | - |
| admin.customer.get | GET /customers/{id} | customer.read | ID -> CustomerSupport | masked contact only, no additional implicit PII fields | - |
| admin.customer.contact | GET /customers/{id}/contact | customer.read, customer.pii.read | purpose Text1to300 -> CustomerContactView | justified task, field scope, sensitive read audited | - |
| admin.customer.orders | GET /customers/{id}/orders | customer.read, order.read | CursorQuery -> CursorPage<OrderAdmin> | customer scope plus Order authorization; placedAtDesc/id | - |

Inventory account creation and adjustment are fully defined above under DC35-05 and inventory.adjust; no extra location-management permission or ERP authority is introduced. The one active logical location is controlled foundation reference data. No refund, manual mark-paid, unrestricted customer edit/export, destructive stock overwrite or ad-hoc state patch endpoint is enabled. Reconciliation resolution beyond trusted requery requires Q-PAY-01/02's evidence/approval rule before an additional command. [Order transitions](../../domain/order.md) and [Payment](../../domain/payment.md) specify rejected cases.
