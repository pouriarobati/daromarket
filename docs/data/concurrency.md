# Concurrency and transaction protocol

Decision: primary PostgreSQL READ COMMITTED for short write transactions with explicit locks/conditional updates; bounded REPEATABLE READ read-only transaction for a composed Storefront response. No external network call inside a write transaction. [PostgreSQL row locks and deadlocks](https://www.postgresql.org/docs/18/explicit-locking.html) explain why lock order and retry are mandatory. SQL fragments below are design pseudocode only.

## Common lock order

Acquire all known participants in this order, sorted by stable ID within each class: idempotency scope; Search control shared publication barrier when the operation affects discovery; route namespace guards; taxonomy/definition/brand/StockLocation reference guards; Product structural roots; SKU roots; Media reference guards; Customer/address guards; Cart and CheckoutAttempt; Order; Payment; PriceTimeline; InventoryReservation then InventoryAccounts; dependent append/join records. Staff assignment workflows take their authorization revision guard before any protected business root. An operation must declare needed participants before mutation. If discovering another participant would invert order, abort/restart after discovery; do not acquire it ad hoc. Row locks are held to commit. Multiple owners receive the same Unit of Work/connection.

Standalone commands may take only their subset. Thus price edits take Pricing alone, while checkout/payment use the ordered superset. A Media-only worker never acquires Product after Media; attachment flows acquire Product then Media. Category/brand/attribute edits that refresh Search declare affected Product IDs before locking and recheck membership under guards. Route changes acquire route guard before Product; Catalog publication includes required route guards even when reusing a path. Reference assignment locks the same guard as retirement, preventing phantom live references.

| Race / operation | Chosen control | Expected losing/retry behavior |
| --- | --- | --- |
| Two Admin edits | strong ETag from version; conditional update WHERE version=expected; increment | second returns 412 PreconditionFailed with safe current version; no last-writer-wins |
| Concurrent price revisions | lock timeline, compare version, validate full replacement, insert immutable revision and swap head | stale version rejects; no overlaps within selected revision |
| Concurrent first price / inventory creation | reference guards then SKU; unique price_timeline(sku_id) or inventory_account(sku_id,stock_location_id); same-key result replay | distinct duplicate create Conflict; no second opening movement/timeline; no partially registered account |
| Inventory adjustments | lock account and compare version; validate onHand delta leaves onHand >= reserved; append movement/Audit/Outbox atomically | stale version412, insufficient balance409; retry only after explicit reread; no lost update |
| Eligibility revoke versus future checkout | both lock Product before price/reservation/accounts; reread current approved status at acceptance | restrictive decision commits before acceptance or after the already serialized purchase; no cached approval bypass |
| Staff TOTP reuse | bound preauth/challenge locks then factor counter CAS; session creation/challenge consume one transaction | at most one verification uses a counter; no static TOTP proof_hash, no duplicate session on transport replay |
| Category A->B versus B->A | exclusive taxonomy structure guard, then current recursive ancestry check | second sees cycle and rejects; READ COMMITTED is safe because guard serializes structure writes |
| Attribute axes/SKU addition | discover definition set, lock definitions then Product structural root and affected SKUs in common order | unique signature/full-axes checks; retry discovery if guard set changed |
| Last stock unit / adjustment | lock account; conditional balances update; movement same transaction | one succeeds; other InventoryUnavailable; never decrement without a movement |
| Reserve multiple accounts | approved allocation policy resolves set, lock accounts sorted; all conditional checks before commit | any shortage rolls back all holds/order creation; no partial reservation |
| Release versus expiry/payment | common Order/Payment/reservation/account locks; CAS held state and DB time | one terminal effect; late success records money exception without resurrecting hold |
| Two cart tabs | owner/version lock; unique item; Idempotency-Key for additive request | stale edit 412; same-key add replay does not add again |
| Two checkout keys/same cart | lock cart/attempt and unique checkout-to-order/cart conversion | second returns existing authorized outcome or Conflict; no second order |
| Accepted quote versus new price/stock | lock relevant timelines/accounts; re-read current source/policy at DB time | mismatch PriceChanged/InventoryUnavailable before order transaction commits |
| Callback duplication | unique receipt/reference; trusted network verification outside tx; coordinator rereads Order/Payment under locks | already applied evidence returns result; distinct unexpected money opens exception |
| Provider timeout/retry | durable initiation key/unknown state, one unresolved attempt unique predicate | reconcile same attempt, do not issue new charge blindly |
| Media attach versus cleanup | attachment/retire share asset reference guard; retire claim fenced by state/version | exactly one wins; cleanup cannot remove bytes newly referenced after a valid claim |
| Media duplicate worker | lease token + pinned source/manifest version; conditional install-ready | stale worker cannot publish manifest; orphan object cleanup is separate |
| Ordinary Search changes | source and active projection same transaction under shared control barrier | rollback together; no committed stale-title/visibility window |
| Rebuild cutover | bounded exclusive control barrier; drain all dirty resource keys from primary and validate, atomic active ID switch | abort cutover on timeout/mismatch; old generation remains current |
| Outbox relay/consumer | SKIP LOCKED claim and lease token; receipt unique+effect transaction | at-least-once delivery; stale ack rejected, effect deduplicated |
| Concurrent RBAC revocation | authorization revision guard/lock; grants checked within privileged transaction | mutation either precedes revocation atomically or rejects; no long-lived grant snapshot |

Deadlock/serialization errors retry the **whole safe local transaction** up to a technical default of three attempts with jitter, within the request deadline; otherwise return retryable Conflict/ServiceUnavailable. Do not retry validation/permission/version failures or repeat external calls through this mechanism. The API's Idempotency-Key stays constant. Exact transaction timeout/query budgets are Phase 04 measurements, not business SLAs.

## Inventory design pseudocode

First slice: `lock active location/SKU/account as required -> compare expected version -> require newOnHand >= reserved >=0 -> update balance -> append immutable opening/adjustment movement + Audit + Outbox -> commit`. Initial account creation records even an explicit zero opening balance. Availability is exactly onHand-reserved from the primary, no external stock freshness dependency.

Later Checkout: `lock approved participants -> require available >= q -> conditional update reserved += q -> append movement -> append reservation/order/outbox/audit -> commit`. SQL affected-row count must equal one; otherwise roll back. Q-INV-02 timing/backorder/allocation policy gates this reservation workflow only. Price changes normalize exact input once at the Money boundary, then lock/replace timeline; no float or intermediate operand rounding.

## Consistent read and review tests

Product card/PDP/metadata/JSON-LD use one bounded primary snapshot including current price at one `evaluatedAt`, current publication and availability. Search returns candidate IDs/rank; authoritative predicates determine items, counts and ordering before pagination. Do not fetch price independently later in the render waterfall. Quote is an explicit versioned observation; Submit always revalidates.

Required later integration tests: two independent DB connections for last-unit reserve, cycle move, published-reference retirement, quote/price race, double checkout, payment/expiry interleavings, duplicate and distinct-paid callbacks, stale media worker, attach/delete and rebuild cutover. Assert durable balances/history/outbox/receipt counts after crash injection, not only HTTP status. These tests are specified here; no DB or test harness is installed in Phase 03.
