# Pricing Operations UX V2

Date: 2026-10-05

Status: **Implemented for SF-BL-033**.

## Scope

This slice improves the existing Admin Price History / Scheduled Pricing workspace without changing Pricing domain authority, persistence units or scheduling semantics.

## Decisions preserved

- Pricing remains an exact immutable-history domain.
- Persisted/API money remains IRR; Admin presentation/editing remains Toman.
- Existing capability `pricing.change`, optimistic version checks and schedule endpoint remain authoritative.
- A scheduled price is a future Timeline revision, not a separate mutable price field.

## UX changes

- Timeline rows use explicit keyboard-accessible selection controls instead of click-only table rows.
- Selected SKU shows current selling/comparison state, future scheduled state, effective time and current revision together.
- Scheduled changes are edited in a dedicated form with Jalali/Tehran date-time input.
- The scheduling form includes a pre-submit Timeline preview showing:
  - current price before the effective time;
  - new selling price after the effective time;
  - optional comparison price;
  - exact effective date/time;
  - explicit warning when an existing future schedule will be replaced.
- Validation feedback is immediate and blocks submission when:
  - selling price is not a positive integer Toman value;
  - comparison price is malformed;
  - comparison price is present but not greater than the selling price;
  - effective time is missing/invalid/not in the future.
- Copy explicitly states that Admin displays Toman while Pricing authority stays exact IRR.
- Responsive layout collapses the timeline summary/form/preview cleanly on smaller Admin widths.

## Shared date input

`JalaliDateTimeField` now supports an optional `onValueChange` callback and synchronizes its internal Persian date state when `defaultValue` changes. This allows Pricing preview state to stay in sync when operators switch between SKU timelines.

## Validation

- Admin lint: PASS.
- Admin typecheck: PASS.
- Admin tests: 7/7 PASS.
- Admin production build: PASS.
- Admin entry bundle: 393.6 KiB, below the 450 KiB budget.
- Repository integrity and `git diff --check`: required before publication.

## Result

SF-BL-033 is complete as a Pricing operations UX improvement. No new pricing formula, currency rule, schedule semantics or production rollout is introduced.
