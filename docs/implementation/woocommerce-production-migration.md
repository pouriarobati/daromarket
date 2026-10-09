# WooCommerce Production Migration — Q-INF-02

Date: 2026-10-09. Status: **Snapshot/discovery foundation implemented; authenticated production capture and target apply remain evidence-gated.**

## Owner decisions

The current WordPress/WooCommerce Admin is the operational source of truth for the legacy Daromarket catalog, price and inventory because those values are maintained manually there.

The migration scope is:

- all valid Products, SKUs/Variations, Categories, Brands/attributes and media;
- current authoritative Price and Inventory from the authenticated source, never from public-page inference;
- all valid Reviews;
- all Customer profiles that can be extracted, without migrating WordPress password hashes;
- every extractable Order without an age cutoff;
- active/in-flight Orders as an operational takeover;
- completed/cancelled/refunded Orders as historical snapshots;
- legacy IDs/provenance sufficient for idempotent replay and reconciliation.

Guest Orders remain guest Orders. Historical Order address/product/price facts remain immutable snapshots even when the current Customer or Product later changes.

Importing a legacy Order must not create a new PSP charge, reserve/deduct Inventory again, or emit a normal new-order side effect. The final WooCommerce Inventory snapshot already reflects legacy Order effects.

After cutover, the new Daromarket Admin becomes the only writable commerce authority. WooCommerce is retained temporarily as a read-only operational archive for reconciliation/support.

## Read-only authenticated snapshot

Run:

`pnpm migration:woocommerce-snapshot`

Required environment:

```
DARO_WC_ORIGIN=https://daromarket.com
DARO_WC_CONSUMER_KEY=<temporary migration key>
DARO_WC_CONSUMER_SECRET=<temporary migration secret>
```

Use the least-privilege credential WooCommerce actually exposes. On the current site the REST API UI does not offer a Read-only option, so a dedicated temporary **Read/Write** key is used; this migration command itself performs GET requests only. Revoke the key after the migration/cutover evidence has been retained. Credentials are sent only in the HTTP `Authorization` header; they are never put in URLs, manifests or Git.

The command writes only below `.local/migration/woocommerce/<timestamp>` by default. `.local/` is ignored by Git and the snapshot can contain Customer/Order personal data, so operators must treat the directory as restricted migration evidence.

Captured resources:

- WooCommerce Product Categories;
- Products;
- Variations for variable Products;
- Customers;
- all Orders across statuses;
- Product Reviews.

The authenticated source is requested with `context=edit`. Products, Customers, Orders and Reviews are bounded by the snapshot `capturedAt` timestamp where the WooCommerce endpoint supports `before`, so new records created while a discovery snapshot is running do not destabilize pagination. Customer extraction intentionally projects the migration-relevant profile, billing/shipping and `meta_data` fields instead of retaining unrelated REST payload fields.

Resources are streamed to deterministic ID-ordered JSONL rather than accumulated in process memory. Each completed file records byte count and SHA-256 in `manifest.json`; partial files keep a `.partial` suffix and are never represented as complete evidence. The manifest records only the source origin, capture time, counts/hashes and reconciliation summaries, not credentials.

## Reconciliation behavior

Snapshot reconciliation deliberately reports rather than guesses:

- missing Category parent references;
- Product → Category references absent from the captured taxonomy;
- historical Order line Product IDs absent from the current Product catalog;
- Order Customer IDs absent from the current Customer export;
- Variation parent inconsistencies;
- Product type/status and Order status distributions.

A missing historical Product or Customer reference is not automatically an error: WooCommerce history may legitimately reference deleted/guest resources. The target importer must preserve the Order snapshot and only link current entities when a stable legacy crosswalk exists. Title/email fuzzy matching is forbidden.

Before implementing status takeover, the authenticated snapshot's complete Order-status distribution must be reviewed. Standard or custom WooCommerce statuses are mapped explicitly; unknown statuses fail closed rather than being guessed.

## Cutover sequence

1. Capture a full authenticated snapshot.
2. Build/validate stable legacy Product/SKU/Customer/Order crosswalks.
3. Dry-run target transformation and produce a reconciliation report.
4. Import into isolated Staging and validate Customer/Order/Price/Inventory totals.
5. Rehearse the cutover and rollback/forward path.
6. Start a short legacy write-freeze.
7. Capture a fresh final snapshot.
8. Apply the final source facts.
9. Reconcile all active Orders, paid/refunded states and final Inventory.
10. Enable new Production traffic only when hard acceptance checks pass.
11. Retain WooCommerce read-only for the agreed verification window.

Hard launch failures include any unmapped active Order, duplicate source Order identity, unexpected Inventory mutation from Order import, or unexpected PSP/payment initiation.

## Current implementation boundary

This slice intentionally implements only the source snapshot/discovery boundary. It does **not** yet:

- create or mutate target Customer/Order/Product rows;
- invent WooCommerce custom-status mappings before source evidence exists;
- create Password/Mobile identity verification records;
- infer historical sales from page views/reviews/stock;
- download media;
- perform a live authenticated request without the operator-supplied read-only credential.

The next implementation slice starts from a real restricted snapshot and adds target crosswalk/import/reconciliation against observed source fields and statuses.
