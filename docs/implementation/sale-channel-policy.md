# Sale Channel Policy — Q-COM-01

Date: 2026-10-08. Status: **Complete (PASS) for Q-COM-01 Sale Channel implementation; production launch remains governed by the separate Class-D blocker registry.**

## Context

Daromarket V1 is one merchant/pharmacy. Some Products can be physically available and priced while online purchase is intentionally disabled. The owner requires this to be an explicit Admin-controlled commerce policy, not an inferred prescription/age/category rule.

## Previous decision

DC35-02 introduced Product `saleEligibilityStatus` (`pending_review | approved | restricted | rejected`) and originally treated `approved` as a purchase prerequisite. That mechanism was deliberately independent from publication and retained immutable eligibility history.

Later commerce implementation already stopped using legacy sale eligibility as the Cart purchase gate. The integration suite explicitly verifies that a `pending_review` legacy value does not prevent an otherwise valid Cart add.

## Reason for change

The owner explicitly rejected a second approval/pending-review bottleneck for ordinary Product creation and requires sale availability to remain under Admin control. A Product may be publicly published, searchable, indexable, priced and physically available while being restricted to in-store purchase.

Using the legacy compliance enum for this requirement would conflate two different concepts and would recreate an approval workflow the owner does not want.

## Decision

Sale Channel is an independent commerce policy.

Product modes:

- `online_and_in_store`
- `in_store_only`
- `inherit_from_category`

Category policies:

- `online_and_in_store`
- `in_store_only`
- `inherit`

Effective resolution order:

1. explicit Product mode;
2. Primary Category policy;
3. nearest ancestor of the Primary Category with an explicit policy;
4. global Store commerce fallback.

Secondary categories never participate in resolution.

The global V1 fallback is `online_and_in_store`. Product Create still requires an explicit Sale Channel choice at the API/Admin boundary; the database default exists only for backwards-compatible migration/direct legacy rows. Selecting `inherit_from_category` requires a Primary Category.

Legacy `saleEligibilityStatus` and its history remain persisted for backwards compatibility and possible future compliance review, but they are advisory metadata and not the ordinary online-purchase gate.

## Storefront behavior

An `in_store_only` Product remains publishable, indexable, searchable and eligible for normal Product/Category/Brand discovery. Sale Channel alone does not change slug, canonical, sitemap membership or lifecycle state.

When physically available, ProductCard/Quick PDP/PDP continue to show current price and availability, but do not expose an enabled Add-to-Cart action. PDP shows the centrally owned pharmacy contact/location facts. Unknown business hours are omitted rather than fabricated.

## Cart and Checkout

The backend resolves Sale Channel at mutation/read time. Direct API calls cannot bypass it.

If a line was added while online sales were allowed and the Product later becomes `in_store_only`:

- the line remains in Cart;
- Cart returns issue `in_store_only`;
- quantity growth is rejected;
- Checkout rejects the Cart while that issue remains;
- the user must remove the line manually;
- no silent deletion occurs.

Reorder also skips a currently in-store-only Product.

## Admin

Product Create requires an explicit Sale Channel. Product Edit can change it later.

Category/Subcategory Create/Edit own inheritance policy. Changing a Category policy does not mass-write Product rows; inherited Products resolve dynamically.

Product list exposes effective channel and source and supports filtering. Existing bounded bulk Product operations support setting Product sale-channel mode with the existing transaction/audit behavior.

## Trade-offs

This keeps V1 operations simple and owner-controlled but intentionally does not implement automatic prescription, OTC, age, consultation, region or regulatory classification. If future compliance requirements demand a legal hold, it should be modeled as a separate explicit gate rather than overloading Sale Channel.

The single-pharmacy profile is centralized in Storefront configuration for this slice. Moving it to an Admin-managed Store Profile is a later operational enhancement and does not belong on Product rows.

## Validation

Executed on the repository-pinned Node 24.21.0 toolchain after rebasing the worktree onto current `origin/main`:

- contract generation/check: PASS;
- full repository typecheck: PASS;
- API unit tests: 76/76 PASS;
- Storefront unit/render tests: 98/98 PASS;
- Admin tests: 15/15 PASS;
- dedicated PostgreSQL Sale Channel integration regression: PASS, including Product/Primary Category/ancestor/global resolution, existing Cart-line retention, increment/add rejection, Checkout rejection and manual removal;
- isolated migration validation: PASS for clean application migration, partial-to-latest upgrade, repeat no-op and runtime application boot;
- targeted ESLint for changed TypeScript/TSX: PASS;
- `git diff --check`: PASS.

The repository-wide lint command is not claimed as green because current `origin/main` contains pre-existing Shipping/Tapin lint failures outside this feature. They are not suppressed or folded into Q-COM-01.
