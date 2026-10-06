# Iran Province / City Delivery Address

Status: **Implemented** for SF-BL-061.

## Decision

New Customer Address and Checkout writes use canonical Iran administrative identifiers rather than free-text province/city values.

The Storefront presents a cascading **Province → City** selector using native selects for both fields. City options load only after Province is selected, and duplicate city names inside the same province are disambiguated with the county name. No free-text city search is exposed.

County is retained as reference metadata but is not another required customer input.

## Reference data and provenance

Migration `0043_iran_geo_reference.js` embeds a pinned, network-independent snapshot from `sajaddp/list-of-cities-in-Iran` release `v3.1.2` / commit `a5e784cf9a815f8127fe18114add01d89dcdcd9c`, whose upstream source is the official 1404 Iran administrative workbook.

The customer-facing projection intentionally uses:

- 31 provinces;
- 484 counties as internal/disambiguation metadata;
- 1,481 filtered real cities;
- stable numeric source identifiers stored as PostgreSQL `bigint`.

The migration never downloads data at deployment time.

## Data model

New reference tables:

- `geo_province`
- `geo_county`
- `geo_city`

`customer_address` and `checkout_attempt` gain nullable `province_id` / `city_id` reference columns.

Existing legacy rows remain readable. The migration backfills IDs only when the existing province/city text maps uniquely and exactly to the pinned reference set; ambiguous or unmatched legacy records retain null reference IDs instead of receiving a guessed location.

New Address/Checkout writes require both IDs. The backend resolves the pair under a composite city/province foreign-key boundary and writes the canonical Persian names into the existing text columns.

## Order snapshot boundary

Order delivery-address fields remain immutable text snapshots. Creating an Order continues to copy the canonical province/city names from Checkout. Later reference-data renames therefore cannot rewrite historical Order addresses.

This feature does **not** define shipping coverage, fees, carrier rules or ETA. Existing Shipping rules continue to match canonical province/city names until Q-FUL-01 is resolved.

## Public API

- `GET /api/v1/storefront/geo/provinces`
- `GET /api/v1/storefront/geo/provinces/{provinceId}/cities`

Both operations are read-only and cacheable for one day with one-week stale-while-revalidate.

Write contracts changed:

- `CheckoutStartWrite`: `provinceId` + `cityId`
- `CustomerAddressWrite`: `provinceId` + `cityId`

Free-text province/city input is no longer accepted for new writes.

## UX and accessibility

- Province must be selected before City is enabled.
- City is selected directly from the Province-scoped native list; no free-text search/input is exposed.
- Duplicate City names are disambiguated with County context.
- The submitted value is always the canonical City ID from the select.
- Native selects preserve keyboard, screen-reader and mobile-platform behavior.
- Loading and retrieval failures have explicit customer-facing states.

## Validation

Validated on 2026-10-05:

- contract generation/check: PASS;
- API typecheck/lint and unit tests: PASS, 59/59;
- Storefront typecheck/lint and tests: PASS, 82/82, including the native cascading selector/no-search UI contract;
- isolated PostgreSQL migration/bootstrap coverage: PASS;
- Geo reference integration: PASS, 31 provinces / 484 counties / 1,481 cities;
- Tehran province/city resolution and wrong-Province City rejection: PASS;
- Customer Address integration: PASS, 3/3;
- full integration suite: 14/17 passed. The three failures are unrelated baseline/environment failures: Catalog Data Quality statement timeout, existing `price_period` test-runtime permission denial, and the PDP query-budget assertion. The PDP query-budget failure was reproduced independently on current `main` without this feature.

The giant Product Slice test currently stops at that pre-existing PDP query-budget assertion before its later Checkout section, so it is not claimed as Checkout runtime evidence for this slice. Checkout still has contract/type coverage and uses the same independently integration-tested canonical `resolveLocation` boundary.

Production deployment or Shipping coverage activation is not implied by this implementation.
