# Integration events and Outbox delivery

Decision D03-09; [ADR baseline](../architecture/search-cache-jobs.md) and [domain map](../domain/domain-map.md). Domain events are in-process facts; only the catalog below warrants durable integration envelopes. Ordinary Search visibility/title/category changes remain synchronous. A pg-boss job is execution metadata, never the original business event.

## Envelope and registration

OutboxEvent schema v1: `eventId UUID`, `eventType string`, `schemaVersion positive integer`, `aggregateType string`, `aggregateId UUID`, `aggregateVersion decimal string`, `occurredAt UTC instant`, `recordedAt UTC instant`, `operationId/requestId/correlationId UUID`, optional `causationId UUID`, `registryVersion string`, `payload object`. Immutable, bounded to 64 KiB as a technical transport limit; reject oversize before commit. Payload schemas below allow only listed fields. No tokens, contact/address, card data, raw gateway response or arbitrary entity serialization. Actor attribution belongs in restricted Audit; public integration payloads need no customer names.

The owner appends envelope and one OutboxDelivery per **enabled required consumer from a versioned registry** on the same transaction/connection as the mutation. Disabled optional consumers have no pending delivery and are not falsely acknowledged. Enabling a consumer later requires an explicit replay/backfill plan and privacy approval; adding a registry entry does not implicitly replay history. Product/Order/Payment aggregate versions are the causal order; UUIDs/timestamps/sequence allocation do not guarantee commit order. Producer uniqueness is aggregate/type/version; multiple line changes are grouped into one bounded event or emit distinct child-root events.

## Event catalog

All names ending `.v1` have schemaVersion=1. ID/version references are sufficient; consumers fetch an authorized current view when appropriate. Events describing immutable financial facts use evidence/order references, not today's mutable prices.

| Event type / producer root | Payload fields beyond envelope | Enabled consumer / effect contract | Ordering / idempotency |
| --- | --- | --- | --- |
| catalog.product.published.v1 / Product | productId, productVersion, policyVersion, routeId | optional approved publication integrations; public Search already updated | latest-version consumers ignore superseded event; key eventId/consumer/effect |
| catalog.product.updated.v1 / Product | productId, productVersion, changedFieldCodes[] (including sale_eligibility when changed) | optional approved integrations; only public-relevant changes | same; bounded codes, no before/after content |
| catalog.product.unpublished.v1 / Product | productId, productVersion, reasonCode | optional approved removal integrations | never resurrect from older published event |
| catalog.product.archived.v1 / Product | productId, productVersion, reasonCode | optional approved removal/retention integrations | tombstone version wins |
| taxonomy.category.changed.v1 / Category | categoryId, categoryVersion, structureVersion, changedFieldCodes[] | optional integrations; rebuild uses transactional dirty keys independently | latest category/structure version |
| taxonomy.brand.changed.v1 / Brand | brandId, brandVersion, changedFieldCodes[] | optional integrations | latest brand version |
| catalog.attributes.changed.v1 / AttributeDefinition | definitionId, definitionVersion, changedValueIds[] | optional vocabulary consumers | current authorized definitions; never mutate historical SKU signatures |
| pricing.sku.changed.v1 / PriceTimeline | timelineId, skuId, timelineVersion, selectedRevisionId | optional price-change integrations | pricing history reference; current offer hydration remains authoritative |
| inventory.account.adjusted.v1 / InventoryAccount | accountId, accountVersion, operationId, movementIds[] | approved stock reconciliation adapter when enabled | movement identity dedup; no assumption of external source ownership |
| inventory.availability.changed.v1 / InventoryAccount | accountId, skuId, accountVersion, availabilityRevision | optional availability subscribers | latest authoritative view, never trust projection to reserve |
| order.created.v1 / Order | orderId, orderVersion, checkoutAttemptId | approved order notification/analytics intents if enabled | immutable order query; logical intent unique by event/template/channel |
| order.cancelled.v1 / Order | orderId, orderVersion, reasonCode | approved notification/analytics | order version; no payment refund side effect |
| order.paid.v1 / Order | orderId, orderVersion, paymentId, evidenceId | approved paid notification/analytics | one settlement effect; analytics never reinterprets browser success |
| order.fulfillment.changed.v1 / Order | orderId, orderVersion, fulfillmentProgress, factId | approved delivery notification | ordered state view; delivery policy activation gated |
| payment.verified.v1 / Payment | paymentId, paymentVersion, attemptId, evidenceId | approved reconciliation/accounting export if enabled | immutable evidence; Order effect was already in producer transaction |
| payment.failed.v1 / Payment | paymentId, paymentVersion, attemptId, evidenceId, failureCode | approved support/notification | no implicit cancellation or second charge |
| payment.reconciliation.required.v1 / Payment | paymentId, paymentVersion, caseId, reasonCode | required internal reconciliation work queue after payment activation | unique case/effect; persistent exception until attributed resolution |
| media.processing.requested.v1 / MediaAsset | assetId, assetVersion, pinnedSourceVersion, profileVersion | required media.processor | source/profile key and fencing; no URL or secret |
| media.processed.v1 / MediaAsset | assetId, assetVersion, manifestVersion | optional editor notification | no automatic product publish |
| media.failed.v1 / MediaAsset | assetId, assetVersion, safeFailureCode | required internal media failure queue when processing enabled | asset/version; safe code only |
| media.cleanup.requested.v1 / MediaAsset | assetId, assetVersion, retirementClaim, manifestVersion? | required media.cleanup | same claim/versioned objects, confirm absence |
| content.published.v1 / ContentItem | contentId, contentVersion, revisionId, routeId | approved content publication integrations | current visibility checked; no raw body |
| content.visibility.changed.v1 / ContentItem | contentId, contentVersion, status | approved visibility integrations | newer visibility dominates |
| seo.route.changed.v1 / RouteClaim | routeId, routeVersion, operationId | approved sitemap/cache integration if introduced | current route; ordinary response remains synchronous |
| identity.delivery.requested.v1 / IdentityChallenge | deliveryIntentId, challengeId, expiresAt | required auth.notification sender if channel enabled | one intent; resolve encrypted restricted secret, expire without send |

No speculative cart-item event, generic `EntityUpdated`, automatic refund event or external search command is required. Notification and analytics activation is business/consent gated; currently this is an event contract, not a running registry.

## Relay, retry, receipt and dead letters

1. Relay claims due deliveries with row locks/SKIP LOCKED, increments attempts and installs a random lease token/deadline in a short transaction. Publish pg-boss job after commit with eventId, consumerCode and lease token. Crash before enqueue leaves an expiring lease; crash after enqueue before marking enqueued may produce duplicate jobs, which is allowed.
2. An enqueued marker is not completion. A reconciler reclaims expired leased/enqueued deliveries without a receipt. All ack/state updates compare the current fencing token; a stale worker cannot close a newer lease.
3. Worker validates event type/version and loads restricted event. Before local effects it verifies the current delivery fencing token/lease in the effect transaction. Local handler effects plus `consumer_receipt(eventId,consumerCode,effectKey)` commit atomically. Unique receipt conflict means return the recorded outcome, not execute effects again. Record delivery completed after effect receipt exists; crash between effect and ack replays safely. External-send intent/reconciliation uses its own stable business key across lease renewal; an expired queue lease cannot authorize a second remote operation.
4. External calls persist a logical intent before sending. Use stable provider idempotency key if supported; ambiguous outcomes remain unknown and reconcile. A local receipt must not falsely certify exactly-once remote delivery.
5. Technical proposed retry defaults: exponential jitter starting 5 seconds, capped 15 minutes, maximum 12 attempts before dead_letter; lease 60 seconds with bounded renewal while active. These are engineering defaults to validate under Phase 04 measurements, not business settlement/notification deadlines. Unknown schema, invalid payload or permanently invalid reference dead-letters immediately with a safe code. Business expiry can stop an auth send even if retry budget remains.
6. Operator recovery requires `operations.jobs.manage`, reason and Audit. Inspect redacted failure; repair cause; replay same event/consumer with a new lease and existing dedup receipt intact. Never edit immutable payload to force success. A corrected event needs a new schema-valid owner event and causation reference. Resolve without effect requires explicit disposition/reason, not a fake completion receipt.

Retention: no delete while any required delivery is pending/leased/enqueued/dead_letter/unresolved; receipts remain while event/job replay is possible, and permanent business unique keys outlive transport records. All consumers must be completed or explicitly resolved, replay window elapsed, queue retries impossible and retention/legal holds satisfied before cleanup. Q-INF-01 sets actual horizons; until then cleanup of events/receipts is disabled. Financial histories are not deleted by Outbox cleanup. Metrics: oldest due age, lease expiry count, retry/dead-letter count, completion age by consumer, unknown remote sends, replay conflicts. Alert thresholds are measured/approved before launch.

Schema evolution: additive optional fields can retain v1 only when old consumers ignore documented optional fields safely; required/semantic changes create `.v2`, with dual-reader/backfill/cutover/retirement plan. Consumer registry records supported versions. Test crash-before-enqueue, crash-after-enqueue, effect-before-ack, out-of-order visibility, stale leases and poison recovery in the future harness.
