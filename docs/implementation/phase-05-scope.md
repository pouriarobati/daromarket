# Phase 05 implementation scope

Status: Complete (PASS), 2026-09-14. Authority: [preserved request](../../references/external/phase-05-request.original.txt), SHA-256 `f980b53f7df5ac6623922de643f79c0a71832ad9f9d1e95d2b0f5bf9d8c0b575`.

The authorized scope is the first Admin → Catalog → Publish → Storefront vertical slice on `phase/05-product-vertical-slice`. No automatic commit, deployment, production staff or product seed is authorized. Phase 04 validation remains historical evidence, not Phase 05 acceptance.

Implementation follows the approved Phase 03.5 contracts: ordinary Search projection changes are synchronous with publication; the Outbox is separately durable. Media processing supplies the required real asynchronous consumer. Price and stock remain independently owned. Pending/restricted/rejected sale eligibility warns but does not block informational publication. Zero inventory is allowed; an absent account means unknown availability. Tax remains not calculated and no final-payable Offer is emitted.

Approved visual sources remain absent. Screens use temporary functional presentation, Persian/RTL semantics and accessible forms. Checkout, Payment, Cart, customer identity, marketplace and final design remain outside this scope.

The frozen Node runtime supplies the Argon2id primitive; its compatibility and authentication/vector checks passed on the frozen runtime. See [Node crypto](https://nodejs.org/docs/latest-v24.x/api/crypto.html#cryptoargon2algorithm-parameters-callback). Operational key delivery and initial staff enrollment require deliberate protected operator input; no credentials in source or command arguments.

See [final validation](../testing/phase-05-validation.md) and [operations](phase-05-operations.md) for executed evidence, provisioning and scope limits.
