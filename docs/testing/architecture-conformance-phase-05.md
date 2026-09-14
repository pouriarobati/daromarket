# Phase 05 architecture conformance

Status: **PASS** after the complete gate and source review. Scope is [Phase 05](../implementation/phase-05-scope.md), not deployment or final visual approval. Original ADRs and all protected Phase 00–03.5 inputs remain unchanged; [Phase 04 evidence](phase-04-validation.md) retains its historical scope.

| Constraint | Implementation and evidence |
| --- | --- |
| First-party ownership / no marketplace | Only Daromarket modules; no external commerce/CMS, Seller or merchant abstraction introduced. |
| Three applications / one backend artifact | API and worker share `apps/api`; Storefront and Admin deploy separately. No new workspace roots or speculative services. |
| Contracts and UI isolation | Canonical OpenAPI generates schema/types and route transport. AST boundary checks forbid UI SQL/storage/framework adapters, cross-root imports and server environment access. HTTP/workflows call owner interfaces; runtime SQL imports there are rejected. |
| Product/SKU versus price/stock ownership | Product stores content, lifecycle and eligibility only. Pricing owns immutable revisions and selected timeline; Inventory owns location/account/movements. Read composition calls owners on a single current transaction. |
| Exact money / unresolved tax | BigInt/rational math and M35 vectors; IRR authority, centralized Toman input and one HALF_UP 10-IRR boundary. No fabricated tax, payable total, zero tax or Product price column. |
| Atomic commands / concurrency | Database unique/FK/check constraints plus version headers and owner locks; write retries only serialization/deadlock errors. Real concurrent price/inventory tests produce one success and one stale-version error. |
| Transactional Outbox | Owner event and delivery insert on the same transaction. Publication fault test rolls back lifecycle, audit, Search visibility and event. pg-boss is downstream execution, never the durable source of pending work. |
| Replay and recovery | Scoped idempotency, delivery fences, consumer receipts, heartbeat, bounded retries, dead letters, operator action audit and orphan sweep. Real S3/PG/worker failure tests, not mocked queue/storage. |
| Search authority and freshness | Versioned Persian normalization/retrieval projection, synchronous active projection on publication/content changes. Public commercial facts and counts come from authoritative owners. No Redis or search cluster. |
| Staff security | First-party Argon2id plus TOTP, DB sessions, explicit realms, current capability checks, strict cookies, CSRF/Origin, shared rate limits and audited operator provisioning/revocation. No customer flow or auth shortcut. |
| Media | S3 bytes and PostgreSQL metadata; quarantine, immutable source/digest, Sharp limits, sanitized versioned manifests, lease/retirement fencing and confirmed cleanup. Browser never receives S3 credentials. |
| SEO / caching | Stable route claims and aliases; server metadata/body/structured data share current DTO. Actual SSR 404 and gateway 503. No mutable cross-request offer caching. No Offer while final tax/payable is unresolved. |
| Scope / visual source | Temporary semantic Persian/RTL forms and pages only; missing final design sources remain a gate. No fabricated design approval or copied discovery screenshots as final designs. |
| Frozen foundation | Node 24.21.0, pnpm 12.3.4, TypeScript 6.0.3 and all exact dependencies unchanged. No new peer suppression or major upgrade. |

Known limits are recorded in [operations](../implementation/phase-05-operations.md): simple SKU slice, deferred scheduling/variant configuration, no full Search/rebuild UI, no production key rotation/retention/SLO claim, bounded first-party ingress adapters and no hosted CI execution. These do not authorize excluded domains or conceal implementation failures. Final runtime outcomes belong in [validation](phase-05-validation.md).
