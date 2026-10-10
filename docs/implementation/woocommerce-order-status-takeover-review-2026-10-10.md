# WooCommerce order status and payment takeover review — 2026-10-10

Status: **observed aggregate evidence; business mappings and operational takeover NOT approved**.

## Evidence and scope

- Verified six-resource authenticated snapshot captured 2026-10-09 19:03 UTC; 9,253 source Orders and 10,301 lines.
- Offline, read-only aggregation of the restricted local Orders JSONL. No Order/customer payloads or IDs are published.
- The source `date_paid` / `date_paid_gmt` fields establish only the **presence of a recorded paid timestamp**; they do not independently prove PSP settlement, available funds, chargeback, or refund correctness.
- An empty WooCommerce `refunds` array is **not** evidence that no actual provider or offline refund occurred.
- Observed source status is **not** an approved Daromarket order/payment/fulfillment status mapping.

## Status reconciliation summary

| WooCommerce status | Orders | With paid timestamp | Newest source Order creation (UTC) | Interpretation                                                                      |
| ------------------ | -----: | ------------------: | ---------------------------------- | ----------------------------------------------------------------------------------- |
| completed          |  5,978 |               5,978 | Review historical corpus           | Historical candidate; independently reconcile completion and refund evidence        |
| cancelled          |  2,588 |                  66 | 2026-10-07                         | Paid timestamp despite cancellation: investigate each impacted payment              |
| failed             |    169 |                 168 | 2026-10-07                         | Paid timestamp despite failure: investigate PSP outcomes; do not mark all as unpaid |
| on-hold            |      2 |                   2 | Older than 2026                    | Needs operational and payment review                                                |
| processing         |      9 |                   9 | 2026-10-09                         | Potentially active: manual shipping and PSP handover required                       |
| pws-courier        |      9 |                   9 | 2025-03-16                         | Custom status; mapping unapproved                                                   |
| pws-deleted        |     24 |                  24 | 2026-06-29                         | Custom status; paid timestamp; never infer cancellation/refund from slug            |
| pws-in-stock       |      2 |                   2 | 2025-03-11                         | Custom status; mapping unapproved                                                   |
| pws-need-review    |      1 |                   1 | 2025-07-07                         | Custom status; mapping unapproved                                                   |
| pws-packaged       |      6 |                   6 | 2026-10-07                         | Potentially active; shipping takeover review                                        |
| pws-post           |    383 |                 381 | 2026-09-30                         | Shipping stage must be reconciled with carrier, not mapped from slug                |
| pws-ready-to-ship  |      1 |                   1 | 2026-02-19                         | Custom status; mapping unapproved                                                   |
| pws-returned       |     67 |                  67 | 2026-08-22                         | Review actual return, refund and stock disposition; no source refund array entries  |
| pws-shipping       |     14 |                  14 | 2026-10-06                         | Potentially active; check carrier and fulfillment takeover                          |

The 14 observed status buckets total 9,253 Orders. The nine `pws-*` statuses remain unmapped. Newest creation times are evidence of recent records, **not** proof that an Order remains open at cutover.

## Fail-closed transition policy

1. Keep immutable source Order status, dates, provider codes, amounts, shipping fields and line snapshots in legacy provenance; do not overwrite these using current Catalog.
2. Obtain WooCommerce configuration/plugin status **labels and actual workflow rules** from merchant/operator; secure approval for each custom status to target Order and Fulfillment states.
3. Reconcile provider transaction ledgers and WooCommerce payment/refund records for orders with contradictory status and paid timestamp, especially 168 `failed`, 66 `cancelled` and 67 `pws-returned`.
4. For every possible in-flight shipment, reconcile status with carrier tracking, assignment, collection, payment, buyer notification and any refund/return before transfer of operating authority.
5. Treat unknown custom statuses, missing payment proof, unresolved customer associations and conflicting totals as BLOCKED; retain the source status rather than projecting guessed target states.
6. Operational importer must be idempotent and side-effect-suppressed: never charge PSP, reserve/deduct inventory, register carrier shipment or issue new-order notification for an imported Order.
7. Repeat the status and payment audit on the fresh final capture during write freeze; current evidence is discovery-only and may change before cutover.

## Decision gate

**Not approved for Production:** No operational Order apply or active-order handover until merchant signs off the state matrix, PSP refunds/settlement reconciliation, shipping tracker and complete staging rehearsal. Source remains system of record until controlled cutover. The isolated staging ledger is already imported and verified; it is not the operating commerce system.

Restricted aggregate machine-readable evidence (not committed): `.local/migration/woocommerce-order-status-evidence-2026-10-10.json`.
