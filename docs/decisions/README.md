# Project decisions

ADR 0001 is the owner-supplied approved constraint. ADRs 0002–0020 record the Phase 02 baseline selected under the [original request](../../references/external/phase-02-request.original.txt), retained after the subsequent architectural review and hardened as recorded in [validation](../testing/phase-02-validation.md). Core approval is not business-policy, procurement, final-design, exact-version or deployment approval. All 20 ADR revisit conditions were reviewed; see the validation review register. Version families and dated evidence remain in [technology research](../architecture/technology-research.md); exact pins require the [mandatory Phase 04 compatibility matrix](../architecture/technology-stack.md#mandatory-phase-04-compatibility-matrix) before feature work. Change consequential choices only with new contradictory evidence, trade-offs and an updated ADR; a newer major alone is insufficient.

- [0001 — First-party commerce ownership](0001-first-party-ownership.md): approved constraint supplied in the Phase 00 brief; not a technology selection.
- [0002 — Modular monolith](0002-modular-monolith.md).
- [0003 — Monorepo and independent applications](0003-monorepo-and-application-boundaries.md).
- [0004 — Storefront SSR framework](0004-storefront-framework.md).
- [0005 — Dedicated Admin frontend](0005-admin-frontend.md).
- [0006 — Structured first-party backend](0006-backend-framework.md).
- [0007 — Transactional PostgreSQL](0007-primary-database.md).
- [0008 — SQL access and migration control](0008-database-access.md).
- [0009 — REST API style](0009-api-style.md).
- [0010 — Contract-first OpenAPI and generated clients](0010-contract-strategy.md).
- [0011 — PostgreSQL Persian search](0011-search-strategy.md).
- [0012 — Conservative commerce caching](0012-cache-strategy.md).
- [0013 — Object storage and media upload](0013-media-architecture.md).
- [0014 — First-party sessions and separate identity realms](0014-authentication.md).
- [0015 — Capability RBAC and audit](0015-admin-authorization.md).
- [0016 — PostgreSQL jobs and transactional outbox](0016-background-jobs.md).
- [0017 — Portable container deployment](0017-deployment-model.md).
- [0018 — UTC and explicit Persian calendar boundaries](0018-time-calendar.md).
- [0019 — TypeScript and production Node LTS](0019-language-runtime.md).
- [0020 — Provider-neutral payment integrity](0020-payment-integrity.md).

See the records below and [target architecture](../architecture/target-architecture.md), [fitness rules](../architecture/fitness-rules.md) and [open-question gates](../architecture/open-question-impact.md).


Phase 04 adds [0021 — Supporting foundation tooling](0021-foundation-tooling.md), accepted after its isolated compatibility checks. It does not replace ADR0001–0020.

Phase 16 adds [0022 — Bounded homepage aggregate read](0022-homepage-read-architecture.md), preserving the existing Storefront freshness/cache decisions while bounding and batching Homepage composition.

## Design and product decisions

- [DDR-0001 — Canonical recovered specification](design/0001-canonical-recovered-specification.md): design-input method; no historical pixel approval.
- [DDR-0002 — Product Discovery semantics](design/0002-product-discovery-semantics.md): Phase 06D.0 contract closure for human review before separately authorized ProductCard implementation; existing architecture ADRs remain unchanged.
