# Architecture

Phase 02 selects one first-party platform baseline whose core passed the subsequent architectural review. Contract hardening covers transactional outbox/pg-boss, Persian Search projection and authoritative reads, Storefront/API isolation, Admin browser security, media failure recovery and Phase 03 obligations. Exact pins require the [Phase 04 compatibility matrix](technology-stack.md#mandatory-phase-04-compatibility-matrix) before feature work. Business answers, provider contracts and final designs remain separate evidence gates. No application implementation has started.

- [Target architecture](target-architecture.md), [system context](system-context.md), [application/monorepo boundaries](application-boundaries.md).
- [Technology stack](technology-stack.md), [qualitative evaluation](technology-evaluation.md), [official version/support research](technology-research.md).
- [Domain ownership](domain-architecture.md), [commerce data/payments/time](commerce-data-architecture.md), [API/contracts/Admin architecture](api-contracts.md).
- [Storefront/SEO/freshness](storefront-seo-architecture.md), [search/cache/jobs](search-cache-jobs.md), [media](media-architecture.md).
- [Security/identity/RBAC/audit](security-architecture.md), [deployment/observability/environments/CI/recovery/scaling](deployment-architecture.md).
- [Fitness rules](fitness-rules.md), [requirements-to-architecture trace](requirements-traceability.md), [all open-question impacts](open-question-impact.md), [Phase 03 input](phase-03-input.md).
- [ADRs](../decisions/README.md), [Phase 02 validation](../testing/phase-02-validation.md), [41-task checklist](../testing/phase-02-task-checklist.md), [project status](../project-status.md).

First-party ownership remains the [approved constraint](../decisions/0001-first-party-ownership.md). The [Phase 01 summary](../current-state.md) remains historical observed evidence; architecture does not imply payment/account/mobile behavior has now been tested. Approved final UI/UX sources are unavailable, so final Design System and pixel-level work remain blocked.
