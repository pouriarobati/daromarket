# Merchandising Rules Engine

Date: 2026-10-05

Status: **Implemented for SF-BL-034**.

## Context

Category Ranking and Product Collection ordering already had independent domain semantics. Merchandising needed a bounded operator-controlled override layer for manual pins and boosts without contaminating the Product/Business ranking formula or making UI position an unversioned side effect.

## Decision

Merchandising overrides are a separate, versioned domain projection with explicit precedence:

`pin > boost > underlying order`

There is **no arithmetic score blending** with Category Ranking.

- A **Pin** assigns a product an explicit position within the override layer.
- A **Boost** assigns a bounded integer priority.
- Products without an override fall through to the existing underlying ordering.
- For Category PLPs, rules apply only to the **default sort**. Explicit shopper sorts such as price/newest/bestselling continue to own the result order.
- For Category default order, the existing active Category Ranking revision remains the first underlying tie-breaker after merchandising overrides.
- For Product Collections, rules precede the collection's existing sort mode.

This keeps merchandising ownership distinct from Product/Business ranking ownership.

## Data model

Migration `0038_merchandising_rules.js` adds:

- `merchandising_rule_revision`
  - scope: `category | product_collection`
  - version
  - state: `draft | active | retired`
  - reason
  - actor/audit timestamps
  - one active revision per scope
- `merchandising_rule_entry`
  - product
  - action: `pin | boost`
  - pin position
  - boost priority

Constraints prevent duplicate Product overrides, duplicate Pin positions, malformed pin/boost shapes and unbounded priorities.

## Business rules

- A Product may appear only once in a revision.
- Pin positions are unique and bounded to 1–1000.
- Boost priority is an integer from -1000 to 1000.
- Category rules may reference only active Products inside that Category or its descendants.
- Product Collection rules may reference only Products resolved by that Collection.
- Eligibility is checked both when a Draft is created and again at activation.
- Activating a Draft retires the previous active revision atomically.
- Every create/activate operation writes an audit record with a required reason.
- Large nested collection scopes fail closed instead of silently validating against a truncated set.

## API

Admin endpoints:

- `GET /api/v1/admin/merchandising-rules/{id}?scopeType=...`
- `POST /api/v1/admin/merchandising-rules`
- `POST /api/v1/admin/merchandising-rule-revisions/{id}/activate`

Capabilities:

- `merchandising.rules.read`
- `merchandising.rules.manage`

The migration grants the new capabilities to the Administrator role only. Existing non-admin role templates are not silently broadened; access can be delegated through the existing RBAC workflow.

## Admin UX

A dedicated **Merchandising Rules** workspace provides:

- Category/Product Collection scope selection
- active revision summary
- explicit precedence display
- override preview
- Draft import using:
  - `productId,pin,position`
  - `productId,boost,priority`
- explicit activation reason
- revision history

The preview intentionally shows merchandising directives rather than fabricating a combined ranking score.

## Runtime ordering

### Category default PLP

1. Pin
2. Pin position
3. Boost
4. Boost priority
5. Existing Category Ranking revision, if active
6. Existing deterministic fallback

Any explicit shopper sort bypasses the merchandising layer.

### Product Collection

1. Pin
2. Pin position
3. Boost
4. Boost priority
5. Existing Collection sort mode

## Future campaign overrides

The data model is intentionally bounded to Category and Product Collection scopes for this slice. A future campaign source can be integrated only with an explicit ownership/precedence contract; no campaign semantics are guessed in this implementation.

## Validation

- API contracts generation/check: PASS.
- API lint/typecheck/build: PASS.
- API unit tests: **39/39 PASS**.
- Admin lint/typecheck/build: PASS.
- Admin tests: **9/9 PASS**.
- Admin entry bundle: **394.1 KiB**, below the 450 KiB budget.
- Isolated PostgreSQL migration validation: PASS for clean migration, partial-to-latest upgrade, repeat no-op and application boot.
- Parser tests cover pin/boost mapping and duplicate rejection.
- API contract tests prove separate RBAC and absence of ranking score fields.
- Repository integrity and `git diff --check`: PASS.
- The broader integration command ran 8/10 integration tests successfully; two pre-existing environment/suite failures remain outside this slice: test-runtime UPDATE permission on `price_period` in `discovery-facets.test` and an MFA verification 500 in `product-slice.test`. The isolated migration/application boot validation for this migration is green.

## Result

SF-BL-034 provides auditable, previewable manual merchandising without changing the Category Ranking formula, shopper-selected sort semantics, pricing, inventory, SEO URL state or Product Collection source ownership.
