# Stable errors

All failures use RFC 9457-style `application/problem+json`: `{type, title, status, code, detail, instance, requestId, errors?, meta?}`. `type` is a stable URN `urn:daromarket:problem:<code>`, `title` stable short label, `detail` safe human explanation, `instance` an opaque request URN, `errors` array of `{path,code,message}` using JSON Pointer paths; no submitted secret values. `meta` is a per-error allowlisted schema, never arbitrary exception data. Localized human text may change; clients use `code`. Required fields are always present. Errors never return stack traces, SQL/constraint names, provider credentials or resource existence across unauthorized ownership.

| Code | HTTP | Safe metadata / caller behavior |
| --- | --- | --- |
| ValidationError | 400 | field errors; fix syntax/type/range/unsupported filter |
| AuthenticationRequired | 401 | realm only; obtain correct session |
| PermissionDenied | 403 | generic action denial, no secret role/grant details |
| ResourceNotFound | 404 | none; includes non-owned/non-public resource where enumeration matters |
| Conflict | 409 | reasonCode, currentVersion?; resolve resource conflict |
| InvalidStateTransition | 409 | currentState and allowedOperations only if caller may read them |
| InventoryUnavailable | 409 | authorized itemId, availableQuantity only if public policy permits; requote |
| PriceChanged | 409 | newQuoteId? and authorized money differences; explicit reacceptance, no automatic charge |
| IdempotencyConflict | 409 | operationId; same key was used for different semantic request |
| RequestInProgress | 409 | operationId; Retry-After; poll/retry same key |
| QuoteExpired | 409 | quoteId; obtain new quote |
| PolicyUnresolved | 409 | questionIds[], blockingIssueCodes[]; operation is not enabled |
| PublishNotReady | 409 | readiness schema with stable issue paths/codes |
| PreconditionFailed | 412 | currentVersion; reload and reconcile edits |
| PreconditionRequired | 428 | requiredHeader=If-Match |
| RateLimited | 429 | retryAfterSeconds; no effect performed |
| MediaNotReady | 409 | assetId,state,safeFailureCode? |
| PaymentOutcomeUnknown | 409 | paymentId,attemptId,nextAction=reconcile; do not create another charge |
| ServiceUnavailable | 503 | retryable boolean; Retry-After where meaningful |
| InternalError | 500 | requestId only; investigate internally |

Domain-specific conflict `meta.reasonCode` vocabulary includes SlugInUse, SkuIdentityConflict, CategoryCycle, ActiveReferences, InvalidPriceInterval, InsufficientGrantScope and ProjectionChangeTooLarge. These remain Conflict unless an explicit code above is more precise. Unexpected DB unique violations are mapped only from known named constraints to these safe codes. Do not expose a raw constraint name. A 202 media/reverification response is pending work with status URL, never a successful published/payment result. All endpoint rows inherit ValidationError/AuthenticationRequired/PermissionDenied/ResourceNotFound/RateLimited/ServiceUnavailable as applicable plus listed domain errors.
