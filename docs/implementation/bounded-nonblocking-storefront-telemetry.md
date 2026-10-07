# Bounded Non-blocking Storefront Telemetry

Status: **Implemented and validated for SF-BL-056.**

## Decision

Storefront analytics and RUM are best-effort side effects. They must never change the success/failure semantics of Cart, Checkout, navigation or rendering.

Both pipelines now use one bounded browser delivery primitive:

- queue limit: 100 samples/events;
- batch limit: 25;
- maximum delivery attempts per item: 4;
- exponential retry delay with bounded jitter;
- maximum retry delay: 8 seconds;
- offline delivery pauses without consuming an attempt and resumes on the browser `online` event;
- lifecycle beacon delivery is best-effort and a refused/thrown beacon is dropped rather than re-entering an unload retry loop.

## Storage and identifier safety

Analytics session lookup is guarded against denied/unavailable `sessionStorage`. A stable in-memory session id is used for the current document when persistence is unavailable. Telemetry id generation has a non-throwing local fallback; these ids are measurement identifiers, not security credentials.

Event/RUM enqueue paths catch all telemetry-only failures. A successful commerce mutation therefore cannot become a user-visible failure because analytics storage, serialization or delivery failed.

## Validation

Validated on 2026-10-07:

- Storefront lint: PASS;
- Storefront typecheck: PASS;
- Storefront tests: 91/91 PASS;
- repository integrity and diff checks: PASS.

Regression tests cover strict retry caps/backoff, beacon refusal without requeue and denied Storage with a stable in-memory UUID.
