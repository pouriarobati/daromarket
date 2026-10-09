# WooCommerce Source Evidence — 2026-10-10

Status: **authenticated source discovery completed for Catalog, Orders and Reviews; Customer full-profile capture remains open.**

This file contains counts, hashes and reconciliation facts only. Raw WooCommerce snapshots contain customer/order personal data and remain under `.local/`, outside Git.

## Authenticated source

- Source: `https://daromarket.com`
- Source kind: `legacy_woocommerce`
- Credential: temporary WooCommerce REST API key, supplied only through a local ignored environment file.
- Snapshot behavior: GET-only for commerce resources; no Product, Customer or Order mutation.
- Core capture window: `2026-10-09T22:33:00.120Z` to `2026-10-09T22:47:17.473Z`.

## Core snapshot

| Resource   | Count | SHA-256                                                            |
| ---------- | ----: | ------------------------------------------------------------------ |
| Categories |   508 | `f783a66a827c52e87f7e7e6115857f312582bd7d38f423ade7fa3ca2b6113d5c` |
| Products   | 1,765 | `ca675c2d68696052603dbd3e58c7bc12f9281036858ca971cc5b22926248c4c3` |
| Variations |    20 | `33f524c0bec22d49250896146ee94ec6589cc4cb618b4f437a1e75ce46a4dda9` |
| Orders     | 9,253 | `614e04a95ce9006083e63b12a632d304a1849e51dc4b1de6b332fd4e4dba7d3f` |
| Reviews    |     3 | `26d9d11323a5c2a2abcf834384ec2e8c9624c5e9111e0e3f98d0bffc2e69b60a` |

Catalog reconciliation for the captured corpus:

- missing Category parent references: 0;
- missing Product → Category references: 0;
- Product types: 1,757 simple and 8 variable;
- all 1,765 current Products are source status `publish`;
- one historical Order line references a Product that is no longer in the current Product corpus: source Product ID `20558`;
- the affected Order is source Order `23081`, status `cancelled`, line title `کپسول پریمنتا نوتراکس (30 عددی)`;
- migration must preserve that immutable Order-line snapshot and must not fabricate or title-match a replacement Product.

## Order corpus

Order date range in the authenticated snapshot:

- earliest: `2021-09-30T08:24:24`;
- latest: `2026-10-09T17:10:44`.

Order counts:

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

The custom `pws-*` statuses are now **Observed** source facts. Their operational meaning and WooCommerce → Daromarket state mapping must be explicitly approved from current operations before active-order takeover. No mapping is inferred from status names alone.

Observed payment method codes:

- `behpardakht_gateway`: 979;
- `payir`: 1;
- `saman`: 263;
- `WC_SamanKish`: 3,165;
- `wc_zibal`: 4,810;
- `WCDigiPay`: 35.

These codes are historical provenance. Importing legacy Orders must not invoke any of these providers or initiate a new payment.

## Customer source evidence

The authenticated `wc/v3/customers` endpoint reports **240,469** Customer records.

The WooCommerce Analytics customer report reports **246,392** rows. The two counts are intentionally not treated as equivalent Customer identities; the difference must be reconciled rather than guessed.

A full client-side REST capture is operationally expensive on the current WordPress installation: a 100-row Customer page takes roughly 30+ seconds. WooCommerce's server-side Analytics customer export was successfully queued with export ID `17915847642595`, but remained at 0% during repeated status checks.

Authenticated WooCommerce System Status reports:

`wp_cron = false`

Therefore the Customer background export cannot currently be accepted as complete evidence. Triggering `wp-cron.php` can execute unrelated due scheduled work and requires an explicit operational decision rather than being silently run as part of migration.

## Current Q-INF-02 disposition

Completed evidence:

- authenticated Product/Category/Variation source snapshot;
- authenticated complete Order corpus snapshot with actual custom status distribution;
- authenticated Review snapshot;
- immutable hashes and counts;
- observed historical Product-reference exception;
- observed Customer source scale;
- observed WordPress Cron operational issue.

Still required:

1. full Customer profile export/capture and count reconciliation;
2. explicit source custom-order-status → Daromarket mapping;
3. Product/SKU/Customer/Order legacy-ID crosswalk;
4. target transformation dry-run;
5. Staging import and reconciliation;
6. final Price/Inventory snapshot at cutover;
7. write freeze, final delta, active-order/payment/inventory reconciliation;
8. revoke the temporary WooCommerce API credential after source evidence collection is complete.
