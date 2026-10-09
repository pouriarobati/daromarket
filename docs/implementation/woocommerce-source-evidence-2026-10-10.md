# WooCommerce Source Evidence — 2026-10-10

Status: **authenticated source snapshot complete for Catalog, Customers, Orders and Reviews; target apply remains gated by crosswalk and operational mapping decisions.**

This file contains counts, hashes and aggregate reconciliation facts only. Raw WooCommerce snapshots contain customer/order personal data and remain under `.local/`, outside Git.

## Authenticated source

- Source: `https://daromarket.com`
- Source kind: `legacy_woocommerce`
- Credential: temporary WooCommerce REST API key supplied only through a local ignored environment file.
- Snapshot behavior: GET-only for commerce resources; no Product, Customer or Order mutation.
- Complete discovery capture window: `2026-10-09T19:03:13.807Z` to `2026-10-09T19:51:39.612Z`.
- Independent verifier result: PASS; every declared JSONL row count, byte count and SHA-256 matches `manifest.json`; no `.partial` file exists in the complete snapshot.

## Complete snapshot

| Resource   |   Count | SHA-256                                                            |
| ---------- | ------: | ------------------------------------------------------------------ |
| Categories |     508 | `f783a66a827c52e87f7e7e6115857f312582bd7d38f423ade7fa3ca2b6113d5c` |
| Products   |   1,765 | `adaf0ceddc09cdf766f159fe6138ad805e46538cf70e7fb97addc4b7a2f4813e` |
| Variations |      20 | `33f524c0bec22d49250896146ee94ec6589cc4cb618b4f437a1e75ce46a4dda9` |
| Customers  | 240,469 | `d44007e7e7d2944541195372c6b3571ba0e87974c2237a3e96154c73c668edfb` |
| Orders     |   9,253 | `614e04a95ce9006083e63b12a632d304a1849e51dc4b1de6b332fd4e4dba7d3f` |
| Reviews    |       3 | `26d9d11323a5c2a2abcf834384ec2e8c9624c5e9111e0e3f98d0bffc2e69b60a` |

Catalog source facts:

- Product types: 1,757 simple and 8 variable.
- All 1,765 current Products are source status `publish`.
- Missing Category parent references: 0.
- Missing Product → Category references: 0.
- One historical Order line references Product ID `20558`, which is no longer in the current Product corpus. It belongs to source Order `23081`, a cancelled Order. The immutable line snapshot must be preserved and no title-based replacement may be fabricated.

## Customer corpus

The authenticated `wc/v3/customers` endpoint produced **240,469 complete profile rows** in the verified snapshot.

Aggregate migration quality:

- profiles with a normalizable Iranian mobile: 1,559;
- profiles with no mobile: 238,904;
- profiles with a non-empty but invalid mobile: 6;
- profiles with email: 239,217;
- profiles without email: 1,252;
- duplicate normalized-mobile groups: 10, spanning 20 profile rows;
- duplicate normalized-email groups: 0.

The prior WooCommerce Analytics customer report count of 246,392 is not treated as the registered-profile authority. Analytics customer rows can represent a different reporting grain, including commerce/guest behavior. Registered profile migration uses `wc/v3/customers`; guest identity remains in immutable Order snapshots.

WordPress System Status also reports `wp_cron = false`. That explains why a previously queued server-side Analytics export remained at 0%, but it no longer blocks the authenticated REST profile capture.

Migration must **not** create verified `customer_mobile_identity` records merely because a legacy billing/shipping phone exists. New Daromarket OTP verification remains authoritative. The 10 duplicate-mobile groups require explicit identity reconciliation before those phones can be assigned to unique target profiles.

## Order corpus

Order date range:

- earliest: `2021-09-30T08:24:24`;
- latest in this snapshot: `2026-10-09T17:10:44`.

Aggregate facts:

- total Orders: 9,253;
- registered-customer Orders: 1,287;
- guest Orders: 7,966;
- Order lines: 10,301;
- Orders with a source paid timestamp: 6,728.

Observed source statuses:

| Source status     | Count |
| ----------------- | ----: |
| completed         | 5,978 |
| cancelled         | 2,588 |
| failed            |   169 |
| on-hold           |     2 |
| processing        |     9 |
| pws-courier       |     9 |
| pws-deleted       |    24 |
| pws-in-stock      |     2 |
| pws-need-review   |     1 |
| pws-packaged      |     6 |
| pws-post          |   383 |
| pws-ready-to-ship |     1 |
| pws-returned      |    67 |
| pws-shipping      |    14 |

The `pws-*` statuses are Observed source facts produced by the active Persian WooCommerce Shipping plugins. Their Daromarket operational-state mapping remains explicit and must not be guessed from the slug name alone.

Observed historical payment method codes:

- `behpardakht_gateway`: 979;
- `payir`: 1;
- `saman`: 263;
- `WC_SamanKish`: 3,165;
- `wc_zibal`: 4,810;
- `WCDigiPay`: 35.

These are provenance only. Importing a legacy Order must never call these providers or initiate a new payment.

## Current target delta

The current local Daromarket target database contains:

- Products: 1,754;
- SKUs: 1,746;
- Customer profiles: 1;
- Orders: 0;
- Order lines: 0.

Stable existing Catalog mapping through `LEGACY-WC-<sourceProductId>` covers 1,746 target SKUs.

Observed Catalog delta versus the complete source snapshot:

- 12 current simple WooCommerce Products are not yet in the target import; their source IDs range in the newly observed 23383–23450 set.
- 8 current variable Product parents already have one unique target Product candidate each but no target SKU.
- 20 WooCommerce Variations require explicit SKU mapping/import.
- one target legacy SKU still represents old source Product ID `20558`, which is no longer in the current Product corpus.
- source Product `23426` has the same title as the old target `20558` Product. They are **not** automatically merged: legacy ID identity wins over title similarity.

The target dry-run intentionally reports the 8 variable-parent candidates but marks every mapping unapproved. Automatic title matching is not used.

## Target dry-run gates

The repeatable no-mutation dry-run reports:

- 10 duplicate normalized-mobile Customer groups requiring identity resolution;
- 8 variable parent mappings requiring explicit crosswalk approval;
- 0 variable parents without a unique current target candidate;
- 20 source Variations requiring SKU crosswalk/import;
- 9 custom `pws-*` Order statuses requiring explicit state mapping;
- target Order corpus currently empty, so no legacy Order has yet been applied.

## Current Q-INF-02 disposition

Completed evidence:

1. authenticated complete Product/Category/Variation snapshot;
2. authenticated complete Customer-profile snapshot;
3. authenticated complete Order corpus including custom status distribution;
4. authenticated Review snapshot;
5. immutable hashes, counts and independent verifier PASS;
6. Customer identity-quality report;
7. source ↔ current-target Catalog dry-run;
8. observed historical Product-reference exception;
9. observed WordPress Cron condition.

Still required before production apply:

1. approve the 8 variable-parent crosswalk entries and create the 20 Variation → SKU mappings;
2. import/create the 12 newly observed simple Products and preserve the old `20558` identity independently;
3. resolve the 10 duplicate-mobile Customer groups without fabricating verification;
4. approve WooCommerce custom Order-status → Daromarket state mapping;
5. implement idempotent Customer/Order/Variation target importer with persistent legacy provenance;
6. run Staging import and full reconciliation;
7. capture final Price/Inventory facts during cutover;
8. perform legacy write freeze, final delta, active-order/payment/inventory reconciliation;
9. revoke the temporary WooCommerce API credential after source-side discovery queries are complete.

Raw source snapshots and reports remain restricted local migration evidence and are never committed to Git.
