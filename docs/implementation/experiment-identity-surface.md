# Experiment Identity Surface Integration

Status: **Implemented**

## Scope

SF-BL-057 closes the measurement-identity gap between durable Feature Flag exposure records and Storefront browser analytics without exposing authentication credentials.

## Design

- Feature Flag evaluation returns `measurementSessionId`, the same opaque server-owned Session UUID written to `feature_flag_exposure.session_id`.
- Browser telemetry validates and adopts that UUID for subsequent analytics/RUM events. Invalid values are ignored.
- The HttpOnly Feature Flag subject cookies remain server-owned; the response exposes only the non-secret measurement identifier required for attribution.
- The first bounded live surface is `storefront.cart.quantity_controls` with surface `cart_quantity_controls`.
- Evaluation occurs only once a positive Cart quantity makes the quantity-control surface eligible to render. Prefetch/server layout evaluation therefore does not inflate exposure.
- If the Flag does not exist, current configured Storefront behavior is preserved. Creating or activating a Flag remains an explicit Admin/experiment decision.
- Reloads and multiple tabs converge on the server Session cookie when that surface evaluates. Anonymous-to-authenticated evaluation can produce a changed assignment because authenticated rollout uses the customer subject; the existing experiment report detects/excludes variant-conflict Sessions rather than silently blending them.

## Attribution semantics

Exposure is server-recorded during evaluation. Outcomes are browser-recorded after telemetry adopts the response Session ID. Experiment reporting continues to require the exact Flag version, rollout reason, first exposure and configured attribution window.

No live experiment, statistical winner claim or rollout percentage is enabled by this implementation.

## 2026-10-25 pause

This page records the original integration design. Subsequent shared-provider code evaluated on every client route, rather than only when the Cart surface was eligible. The local flag response was `missing` and did not change the baseline UI. By owner decision, the Storefront browser Cart evaluator has been removed until a real experiment is commissioned. Generic backend evaluation and measurement support remain available, but Cart flag exposure/session adoption is not currently active. The deployment toggle and operational Cart kill switch still control the presentation.

## Validation

- API contract generation and API typecheck pass.
- Storefront lint/typecheck pass.
- Storefront test suite passes 92/92, including measurement Session adoption and invalid-ID rejection.
- API unit tests pass 59/59.
- Full PostgreSQL integration suite passes 22/22; the experiment analytics integration asserts that the evaluation response Session ID equals the Session ID persisted for attribution.
- Migration replay/application boot validation passes.
- Repository integrity and `git diff --check` pass.
