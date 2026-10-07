# Effective Promotion Price in Discovery

Status: **Implemented and validated for SF-BL-054.**

## Decision

Category, Brand and Search discovery use the same effective Promotion price that ProductCard presents. The discovery price is the lowest effective price across currently priced enabled SKUs.

For each SKU, an active Promotion is eligible only inside the transaction-stable PostgreSQL `now()` snapshot. Invalid/non-discounting effects are ignored. Overlap precedence remains the existing Promotion policy: lowest payable price, then earliest expiry, then stable Promotion id.

No Promotion stacking rule was added.

## Scope

The shared SQL expression now owns:

- Product discovery price-range bounds;
- min/max price filtering before pagination;
- price ascending/descending sorting before pagination;
- Category and Brand facet counts that depend on the selected price state;
- Search price-range/filter/sort behavior.

Cart, Checkout and Order pricing authority are unchanged.

## Correctness

Percentage Promotions use the existing `consumer-price-v1` rounding semantics in SQL. Fixed-amount Promotions subtract the exact IRR amount and are accepted only when the result is positive and below base selling price.

PostgreSQL `now()` is stable for the read transaction, so range/count/filter/order queries observe the same campaign-window instant.

## Validation

Validated on 2026-10-07:

- API lint: PASS;
- API typecheck: PASS;
- API unit tests: 59/59 PASS;
- API integration tests: 22/22 PASS;
- clean/partial/replay migration and runtime boot validator: PASS;
- repository diff check: PASS.

Integration coverage includes overlapping active campaigns, ignored expired/retired campaigns, Brand effective-price range/filter/sort and Search max-price eligibility using the discounted price.
