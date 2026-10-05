# Product Quality Score

Date: 2026-10-05

Status: **Implemented for SF-BL-035**.

## Decision

Product Quality Score is operational guidance only. It is not a customer-facing product-quality, medical, ranking, or trust claim.

Version `product-readiness-v1` uses eight equally weighted, evidence-backed readiness checks: Brand, taxonomy assignment, product description/content, ready primary media, enabled sellable SKU, current authoritative price, active-location inventory account, and active SEO route.

Score = rounded percentage of passed checks. Missing SKU also fails dependent current-price and inventory checks because those capabilities are not operationally ready without a sellable SKU.

Legacy review/sales identity conflicts remain visible Data Quality issues but do not affect the Product Quality Score.

## API / Admin

The existing capability-gated read-only `GET /api/v1/admin/catalog/quality` now exposes:

- `qualityScore` (0-100), `scoreVersion`, and all eight pass/fail `scoreChecks` per Product.
- summary average and readiness buckets: critical (<50), needs attention (50-74), nearly ready (75-99), ready (100).
- `missing_description` as an explicit issue.
- optional `maxScore` filtering for operational triage.

Admin Data Quality now shows the score, exact checks that caused it, readiness summary buckets, and score filtering while retaining direct drill-down to the Product editor. No automatic repair or product mutation is introduced.

## Validation

- API Contracts build/generation: PASS.
- API typecheck: PASS.
- Admin typecheck: PASS.
- Unit/integration coverage updated for the versioned score contract.
