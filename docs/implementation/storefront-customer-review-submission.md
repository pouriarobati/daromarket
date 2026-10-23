# Customer review submission (2026-10-23)

Status: **Implemented** on branch `feat/customer-review-submission-20261023`. Extends [Reviews & Ratings Domain](storefront-reviews-ratings-domain.md) (SF-BL-025), which deliberately left customer-authored submission for a separate eligibility/abuse contract.

## Owner-approved rules (2026-10-23)

| Rule         | Decision                                                                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Eligibility  | Only a signed-in (OTP) customer with an Order in status `delivered` that contains the Product.                                                                                  |
| Publication  | Every submission is stored `pending` and appears only after staff approval in the existing Admin moderation queue (`content.review`). Nothing auto-publishes.                   |
| Editing      | The author may edit while the review is `pending`; once moderated (published, rejected, spam, trash) it is locked. One review per customer per Product (existing unique index). |
| Display name | Chosen by the customer, 2–40 characters, pre-filled from the profile display name. Phone and email are never exposed.                                                           |

Not decided by this change: health/legal content governance (Q-CON-01) stays open; manual moderation is the control until that policy exists.

## API

| Operation                           | Path                                                     | Notes                                                                                                                |
| ----------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `storefront.customer-review.get`    | `GET /api/v1/storefront/customer-reviews/products/{id}`  | Returns `eligible`, `suggestedDisplayName` and the customer's own review (any status) with `editable`.               |
| `storefront.customer-review.submit` | `POST /api/v1/storefront/customer-reviews/products/{id}` | Requires `Idempotency-Key` and same-origin browser proof. Create without `version`; edit with the current `version`. |

Both require a customer session (401 otherwise) and respond `Cache-Control: no-store`. Errors: 400 invalid rating/text (10–2000 characters after trimming)/name; 403 `ReviewRequiresDeliveredPurchase`; 404 inactive or unknown Product; 409 `ReviewLockedAfterModeration`; 412 missing or stale `version` on edit.

Storage uses the existing `native_customer` review shape: `verified_purchase=true`, `verified_purchase_evidence='order_line'` and the delivered order line id, so the database constraint keeps the verified badge truthful. Each create/edit adds a moderation-history row with `actor_service_code='storefront_customer'`. No migration was needed.

## Storefront

`CustomerReviewForm` renders under the PDP review list. Signed out: a sign-in prompt. Signed in but not a delivered buyer: an explanation. Eligible: a 1–5 rating radio group (44 px targets), text area and display-name field, with client-side checks mirroring the server limits (`src/reviews/review-draft.ts`). After submitting, the form says the review appears after approval and offers editing while pending. Reviews that have been moderated show a status line instead of the form. Requests go through the same-origin proxy `app/api/customer-reviews/[[...segments]]`.

## Validation (local, Windows, pinned Node 24.21.0 / pnpm 12.3.4)

- New integration test `customer-review-submission.test.ts` against the local PostgreSQL test database: signed-out 401; not purchased and shipped-only 403; four invalid inputs 400; create → pending, verified, history row, absent from public reviews; edit without version 412; edit with version keeps pending; after publication the review is locked (409) and publicly visible without the customer's phone number.
- Full `pnpm test:integration`: 37/37 plus migration validation PASS.
- E2E (`pnpm test:e2e`, Playwright Chromium 156): a signed-in customer with a delivered Order submits a 5-star review through the PDP form; the stored row is `pending`, verified, with the chosen name. PASS.
- Typecheck and lint (all workspaces), API unit 149/149, Storefront 155/155 (3 new draft-rule tests), contract generation check.
- Not covered: real-device/manual screen-reader review of the new form; customer-facing rate limiting beyond eligibility, idempotency and one-review-per-Product.

## Follow-ups (2026-10-23)

- **Account "نظرات من":** `storefront.customer-review.list` (`GET /api/v1/storefront/customer-reviews`, customer session, no-store) returns the customer's own reviews (newest 50, with status and whether still editable) and up to 20 delivered Products not yet reviewed, newest delivery first, each with the delivered order number. Only active Products with an active Product route are listed. The account page shows both lists with links to the Product's review form; it has a sidebar entry.
- **Admin queue:** `admin.review.list` accepts `sourceKind` (`native_customer` or `legacy_woocommerce`, bound into the cursor) and returns `pendingCount` for the selected source. The Reviews screen adds a source filter and column and a pending-count button that filters to pending reviews.
- Validation: the integration test now also covers the summary (awaiting before review, listed after, 401 signed out) and the Admin source filter/pending count; a new Admin browser test checks the count, the source column and the exact list queries; the E2E opens the account page after submitting and finds the pending review. Integration 37/37, Admin unit 40/40, Admin browser 27/27, Storefront 158/158, E2E PASS, Admin entry bundle 424.1 KiB.
- CI note: the first push (`f6dce38`) failed Foundation because the test read an existing route namespace that a fresh CI database does not have (a local database populated by earlier runs hid this). The test now provisions reference data first, as other route-dependent tests do.
