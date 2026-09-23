# Phase 14 Launch Preflight / Cutover Readiness

Status: **Complete (PASS) for launch-preflight tooling; target production launch remains BLOCKED.**

## Prioritization

Post-13 review did not authorize a new commerce runtime. Attribute filtering still lacks approved cross-value AND/OR and Product-vs-SKU scope semantics. Availability filtering cannot equate stock availability with `purchasable` while the current informational slice intentionally exposes `purchasable=false`. Cart/Checkout remains blocked by Class-C reservation, tax/final-payable, fulfillment and customer identity policy.

The least ambiguous next capability is therefore a production launch preflight that turns existing deployment/security/SEO decisions into an executable gate without deploying anything.

## Executable preflight

`pnpm launch:preflight` validates repository/release invariants and reports unresolved production blockers without treating them as a CI failure.

`pnpm launch:preflight -- --assert-launchable` is the operator gate for a real launch decision. It fails while any registered Class-D blocker remains open.

`pnpm launch:preflight -- --environment` additionally builds the backend artifact and validates the supplied production environment contract without connecting to PostgreSQL, S3 or telemetry endpoints.

## Environment contract

The environment check reuses the existing production config loaders rather than duplicating application configuration rules. It therefore inherits fail-closed validation for production DB TLS, S3 HTTPS, bounded ports/pools, origin syntax and identity key formats.

Phase 14 adds launch-specific requirements:

- `DARO_ENV=production`;
- a non-`local` release identity;
- telemetry enabled with an explicit OTLP endpoint;
- separate Admin and public origins;
- runtime environment must not contain `DARO_MIGRATION_DB_URL`;
- identity lookup and encryption keys must be distinct, not merely well-formed.

The last rule also hardens `loadSecurityConfig` itself, closing a documented security invariant that had not previously been enforced in code.

Environment preflight prints only safe configuration status and release identity. It does not print DB/S3 credentials, identity keys or other secret values.

## Static release checks

The repository preflight verifies pinned Node/pnpm, digest-pinned production Node images, non-root runtime users, environment-variable inventory, SEO cutover routes and the 89-row Phase 13 redirect register.

## Machine-readable launch blockers

`docs/deployment/launch-blockers.json` mirrors every current Class-D question from the Phase 03.5 disposition. The preflight compares the registry against the source table on every run, so a blocker cannot be silently added, removed or reclassified in only one place.

Current target-production blockers are:

- Q-COM-01 — production sale/legal eligibility policy;
- Q-INV-01 — launch inventory controls for lot/expiry/quarantine/recall;
- Q-FUL-02 — returns/damage/temperature/delivery-failure policy;
- Q-SEO-01 / Q-SEO-02 — approved SEO value/landing/redirect migration decisions;
- Q-CON-01 — qualified content ownership/evidence;
- Q-INF-01 / Q-INF-02 — production SLO/capacity/recovery/geography/retention and controlled source migration evidence.

These gates are not equivalent to implementation defects. They are owner inputs required before target production activation.

## Artifact evidence

Phase 14 builds the three existing OCI production targets from `infrastructure/Dockerfile`: backend, Storefront and Admin. The exact Node base remains digest pinned and all three runtime images execute as the unprivileged `node` user.

The backend remains one immutable artifact with API/worker selected by command; no migration credential or build/install step is added to production startup.

## Explicit exclusions

- no production/staging deployment, DNS, CDN, ingress or secret-store mutation;
- no production database migration or staff provisioning;
- no invented SLO/RPO/RTO/retention values;
- no resolution of legal/content/inventory/SEO owner decisions;
- no Cart/Checkout/Payment activation;
- no Attribute or Availability facet semantics;
- no Search Console submission or production crawler observation.

## Validation summary

Static launch preflight passes and reports eight synchronized Class-D blockers. A synthetic production environment passes the environment contract; invalid production boundary cases fail closed in unit tests.

API lint/typecheck pass and API tests pass **11/11**. Backend, Storefront and Admin production Docker targets build successfully and inspect as non-root `node` runtimes.

`--assert-launchable` intentionally fails while the eight Class-D blockers remain open. This expected failure is the core safety property of the phase, not an incomplete implementation.

See [Phase 14 validation](../testing/phase-14-validation.md).
