# Verified shipping-weight workflow

This is a **production-data remediation** tool, not a weight-estimation algorithm.
Never substitute net-content volume, product categories, or arbitrary default weights for a measured **per-SKU shipping weight in grams**.

## 1. Export missing weights

From repository root, with an existing local `.local/api.env`:

```powershell
node --env-file=.local/api.env apps/api/scripts/export-shipping-weight-template.mjs
```

Default output is `.local/shipping-weight-template.csv`, ignored by Git. Do not change `sku_id`. Fill **both** `verified_weight_g` and `evidence_source` for each approved row. Remove incomplete rows before importing.

Acceptable evidence includes verified supplier specification URLs, measured weights approved by the warehouse, or a verified supplier invoice/reference. An unverified or guessed weight is not acceptable.

## 2. Preview and apply

Apply database migration `0062_shipping_weight_verification.js` through the normal migration command before importing.

```powershell
node --env-file=.local/api.env apps/api/scripts/import-verified-shipping-weights.mjs .local/shipping-weight-approved.csv
node --env-file=.local/api.env apps/api/scripts/import-verified-shipping-weights.mjs .local/shipping-weight-approved.csv --apply
```

Dry-run is the default. A successful dry-run makes **zero changes** to the database. Applying changes writes an evidence record with a unique batch ID in `shipping_weight_verification` in the same transaction that updates `sku.weight_g`.

The importer checks SKUs, duplicate IDs, numeric gram limits, and evidence fields; it never overwrites an SKU that already has a weight. It rolls back the complete import on any invalid input or database failure.

## 3. Release gates

Do not activate a weight-priced carrier for a basket with any missing SKU weight. The backend must keep rejecting a provider quote that cannot be calculated reliably. Tipax additionally requires a supported provider city, configured dimensions, GPS coordinates, and actual merchant service activation. Validate the checkout shipping selection, order snapshot, payment transition, carrier registration, label, and tracking against staging before Production.

## Tipax geographic IDs (V4)

The postal Tapin V2 province/city codes **must not** be used for Tipax V4.
Migration `0063_tipax_geography.js` adds independent `tipax_geo_city_map` records.
After applying migrations, sync provider-confirmed destinations:

```powershell
node --env-file=.local/api.env --env-file=.local/security.env apps/api/scripts/sync-tipax-geo.mjs
```

The sync requires configured API credentials, runs only against local DBs by default, matches province + city names uniquely, skips ambiguous entries, and only stores cities for which V4 reports `tipax.is_available=true`. The storefront must not offer Tipax for destinations without an explicit mapping.

**Never auto-enable Tipax or create a chargeable shipment to test connectivity.** Merchant service activation, recipient GPS coordinates, parcel dimensions/weight, and the complete order-registration workflow must be validated first.

## Parcel dimensions and retry safety (migration 0072)

Apply `0072_tipax_parcel_dimensions.js` before deploying the updated API. For every Tipax method, use Admin → Shipping to enter **measured parcel length, width and height (cm)**. Existing methods intentionally have `NULL` dimensions: the former hardcoded `5×5×5` values were not reliable. No Tipax quotation or registration may proceed without valid dimensions, and the same values are frozen in the checkout provider snapshot.

Carrier registration is **not an automatically retried operation** after a timeout, malformed response, worker lease expiry, or an ambiguous failure. The shipment is marked `failed` with `TapinRegistrationOutcomeUnknown` and an admin notification. Before any subsequent registration, operators must reconcile the order number/manual ID in Tapin or Tipax to determine whether a paid/chargeable shipment was created. Reconcile existing carrier IDs/tracking details first; never reset the registration state or call the register endpoint again merely because the local response was lost. For confirmed provider rejections, correct the cause first.
