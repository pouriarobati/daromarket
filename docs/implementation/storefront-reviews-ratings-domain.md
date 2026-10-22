# Reviews & Ratings Domain

Date: 2026-10-05

Status: **Implemented for SF-BL-025 domain/moderation/public-read scope**.

## Goal

Establish a first-party Reviews & Ratings domain before applying migrated legacy reviews to the live Storefront. The implementation separates public review presentation from moderation/provenance data, derives rating aggregates from approved records, and gives Admin an auditable moderation workflow.

## Domain ownership

The Reviews domain owns:

- Product review records and 1–5 ratings.
- Publication state: `pending | published | rejected | spam | trash`.
- Verified-purchase truth and evidence source.
- Staff/legacy public replies.
- Moderation history and audit events.
- Public review projections and rating aggregates.
- Legacy provenance needed for idempotent migration.

Catalog owns Product identity. Orders remain authoritative for native verified-purchase evidence. Reviews never mutate Order, Payment, Pricing or Inventory state.

## Data model

Migration `0033_reviews_ratings_domain.js` upgrades the legacy `product_review` target and adds:

- optimistic `version`;
- optional native `customer_id`;
- `verified_purchase_evidence = legacy_source | order_line`;
- optional authoritative `verified_order_line_id`;
- moderation actor/timestamp fields;
- canonical `created_at / updated_at`;
- native one-review-per-product/customer uniqueness;
- public/admin read indexes;
- `product_review_moderation_history`;
- `product_review_reply`.

The verified-purchase constraint fails closed: a true verified flag is invalid unless its matching evidence is present. A migration validation regression test covers this invariant.

## Public contract

Public Product reads expose only approved reviews.

- `GET /api/v1/storefront/products/{id}/reviews`
- PDP `ProductPage.reviews` includes the first five published reviews plus a derived summary.
- JSON-LD `aggregateRating` is emitted only when at least one approved review exists.
- Review summaries are calculated from published rows; no imported/fabricated aggregate counter is trusted.
- Public review/reply schemas exclude source IDs, customer IDs, moderation actors, order-line IDs and migration internals.
- Empty-review products render an explicit empty state and do not invent a rating.

## Admin moderation

Capability: `content.review`.

Admin provides:

- filtered review list by status/rating;
- review detail with legacy provenance where applicable;
- optimistic-concurrency moderation using version / If-Match;
- mandatory moderation reason;
- moderation history;
- public staff reply creation only for published reviews;
- verified-purchase evidence display;
- audit logging for moderation and staff replies.

Moderation reruns do not silently overwrite an Admin decision: the legacy importer updates source-derived content/provenance but does not force publication status during conflict updates.

## Storefront presentation

PDP now renders:

- average rating and review count when reviews exist;
- 5→1 rating distribution;
- reviewer display name;
- verified-purchase badge only when evidence exists;
- review body/date;
- published staff/legacy replies;
- explicit no-review state.

No review author email, IP, user-agent or hidden provenance is exposed.

## Legacy migration integration

The existing legacy review importer now writes the expanded Reviews schema idempotently:

- original source review/product IDs remain provenance keys;
- legacy verified-purchase evidence is explicit;
- source timestamp is preserved as review creation time;
- repeated imports update changed source data without duplicate rows;
- importer reruns do not overwrite moderation publication state.

Historical sales migration remains independently source-gated.

## Deliberate scope boundary

Update 2026-10-23: customer submission is now implemented under owner-approved rules; see [Customer review submission](storefront-customer-review-submission.md). The paragraph below records the original boundary.

This slice does **not** activate new customer review submission/editing. Native review storage and order-line evidence are modeled so a later authenticated submission flow can be added without changing public/moderation semantics. Enabling user-generated review writes requires a separate abuse/rate-limit/eligibility UX contract and is intentionally not inferred from legacy migration requirements.

## Validation

- API typecheck: PASS.
- API unit tests: **31/31 PASS**, including review contract/privacy/evidence tests.
- Targeted Reviews integration test on isolated PostgreSQL 18: PASS.
- Clean shadow-schema migration from partial history → latest, replay no-op and application boot: PASS.
- Admin typecheck/tests: **7/7 PASS**.
- Storefront typecheck/tests: **69/69 PASS**, including review rendering, privacy-safe public projection and empty state.
- API contract generation/check: PASS.
- Full integration suite currently retains an unrelated pre-existing Product Slice MFA verification failure; the Reviews integration itself passes independently.
- Repository diff/integrity checks are required before publication.

## Result

SF-BL-025 closes the required domain, moderation, safe public-read and legacy-migration foundation. Customer-authored review submission remains a separately bounded future capability, not an implicit production activation.
