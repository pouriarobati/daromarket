# Phase 02 validation

Validation date: 2026-09-11. Baseline: clean Git worktree at `a43fd4c` before Phase 02. The [original brief](../../references/external/phase-02-request.original.txt) authorizes technology/architecture documentation only. This record does not claim application tests passed.

## Original Phase 02 executed checks

- `python scripts/validate-architecture.py` passed: 19 architecture documents (including index/trace), 20 ADRs with all required sections, all 41 tasks, 97 unique mapped requirements, 23 unique question impacts and seven structurally checked Mermaid diagrams.
- Embedded Phase 01 validation passed: all 89 read-only and nine cart-session captures, original plans/CSV/summary, verified historical empty-cart cleanup, 17 leaf sitemaps, all local Markdown link targets/table shapes, script syntax and URL guards. No site requests were made.
- Original Phase 02 attachment and preserved copy SHA256 match: `5383e6b04ec047ec9f67f1e4d8ec930defdb2ce6f0be4bbf6043bbd1bd2441a0`.
- Protected discovery/SEO/design evidence, requirement definitions, prior briefs and historical validation records have no diff against `a43fd4c`. Approved ADR 0001 decision text remains byte-identical within the expanded record.
- Git path/extension review and `git diff --check` passed; 55 expected changed/new files: documentation/reference brief plus three offline utility files (new architecture validator, updated discovery validator and a one-line summary-generator ID fix). High-confidence credential scan found no matches. No application artifacts/packages or live infrastructure were created; changes remain uncommitted.
- Final review covered ownership, local transaction coordination, payment verification/idempotency, Persian search, media quarantine, SEO/offer parity, calendar gates, least-privilege Admin and provider/operational uncertainties. Version compatibility and runtime guarantees remain future acceptance tests, not inferred passes.

## Requested architecture validation

| Check | Result |
| --- | --- |
| Technology decisions trace to requirements | PASS — category decisions/ADRs reference requirements; complete 97-ID architecture trace |
| Selected technologies have clear responsibilities | PASS — stack includes responsibilities, trade-offs and prohibited uses |
| No ready-made commerce/CMS system of record | PASS — first-party constraint retained |
| Modular monolith explicitly evaluated | PASS — selected; microservice revisit requires measured evidence |
| SEO affects architecture | PASS — SSR, route ownership, eligibility, sitemap/facets and snapshot parity |
| Admin affects architecture | PASS — separate static app/origin/realm, capabilities and audited operations |
| Media upload defined | PASS — authorized quarantine upload, pinned validation, derivatives and cleanup |
| Pricing/inventory ownership defined | PASS — explicit owner operations and local atomic commitment |
| Payment abstraction defined | PASS — provider-neutral intent/attempt/verification/reconciliation, no implementation |
| Persian search addressed | PASS — versioned normalization/corpus and PostgreSQL projection |
| Calendar/time defined | PASS — UTC instants, date/zone/calendar boundaries and required fixtures |
| Iranian infrastructure considered | PASS — measurable reachability/storage/provider/latency/procurement gates |
| No beta core selected | PASS — official release labels checked; unsupported/experimental choices excluded; stable 0.x caveats explicit |
| No application implementation | PASS — no manifests, packages, schema, migrations, apps, indexes or production configuration |
| Documentation links resolve | PASS — offline local target and table checks |
| Expected Phase 02 diff only | PASS — explicit allowlist, protected evidence and source hash checks |

## Coverage and limits

The [41-task checklist](phase-02-task-checklist.md) maps every original requested deliverable. The [architecture trace](../architecture/requirements-traceability.md) maps all 97 existing requirements, including two previously omitted alphanumeric NFR IDs. The [question impact register](../architecture/open-question-impact.md) covers all 23 unresolved questions. ADR 0001's approved decision text is preserved; ADRs 0002–0020 record the baseline retained and hardened following the subsequent architectural review below.

Official version/support research was performed without re-crawling Daromarket. Search snippets were checked against opened primary documentation/releases; prerelease labels and support limitations are explicit in [research](../architecture/technology-research.md). No current-site evidence, final design assets or business answers were fabricated. Exact dependency combinations, provider compatibility, browser rendering, field Core Web Vitals, database/query load, migrations and real payments have not been tested.

The Phase 01 validator originally froze AGENTS/architecture/decisions, which this request explicitly authorizes updating. Its new opt-in `--phase-02` mode preserves the original strict default and all source/design/evidence guards. Its ID matcher and the summary generator now include alphanumeric groups (A11Y/I18N); their existing requirements were not changed, and two missing rows were added to the evidence trace. Historical Phase 01 validation remains untouched. The summary generator was syntax-checked but not executed; no generated discovery evidence was rewritten.

## Subsequent architecture hardening review

Date: 2026-09-11. Source: user-supplied follow-up beginning “Phase 02 has passed architectural review” in attachment `901626dc-e15e-4af4-a37c-c40aed3847e9/pasted-text.txt`, SHA256 `9fbbb00e8cdab3c82baba4e1d8e82993279921f4544a2dc797279acc63ba5b91`. The follow-up authorizes documentation/ADR corrections only and explicitly retains the core. It does not authorize Phase 03 design execution, Bootstrap, installs or application implementation.

**Architecture Review Status: PASS. Phase 03 Readiness: PASS to begin detailed design with the recorded dependent freeze gates.** Runtime/compatibility verification remains unexecuted and mandatory in Phase 04 before feature work.

| Follow-up requirement | Corrected contract / review result |
| --- | --- |
| 01 — Preserve core | PASS — first-party modular monolith/monorepo; independent Next Storefront, React/Vite Admin and Nest/Fastify API; PostgreSQL/Kysely/pg, REST/OpenAPI, PG search/no Redis, S3, pg-boss and OCI/Docker retained |
| 02 — Family versus pin | PASS — Phase 02 family selection separated from exact Phase 04 matrix-tested pins, committed lockfile and reproducible frozen install; no silent latest |
| 03 — TypeScript | PASS — initial 6.x; 7.0 stable/native/API limitation distinguished from the future 7.1+ stable API, lint/framework/build and no-regression migration gate |
| 04 — Transactional Outbox | PASS — authoritative mutation + OutboxEvent same transaction/connection; relay after commit → pg-boss → safe consumers. Ownership, fields/version, delivery states, race/crash recovery, idempotency, poison events, retention and correlations explicit; queue is not an unproven outbox substitute |
| 05 — PG Search | PASS — explicit projection and field scope; versioned Persian normalization corpus covers Yeh/Kaf, Unicode, diacritics, whitespace/ZWNJ, digits and Latin case without destroying originals/distinctions |
| 06 — Freshness versus correctness | PASS — retained synchronous ordinary projection; every async discovery path needs a Phase 03 numeric bound/measurement/owner/breach response. Candidate IDs hydrate current authoritative text/publication/price/inventory before commercial filters/counts/pagination; no old-index offer fallback |
| 07 — Storefront/API | PASS — explicit Browser → Next server → API → Domain/Application → PG diagram; no direct DB access, no SEO-critical browser waterfall, minimal client interaction fields/actions |
| 08 — Admin boundary | PASS — mandatory Phase 03 matrix for session/audience, cookie scope/Strict/Secure/HttpOnly, CSRF/CORS/Origin, rotation/logout/revocation, API RBAC and audit correlation |
| 09 — Media consistency | PASS — SQL metadata versus object binaries, partial lifecycle/failure matrix, idempotent finalization/manifests, deletion claim shared with attachment guards, orphan handling and atomic variant-media reassignment |
| 10 — Phase 03 guardrails | PASS — all requested Product/SKU through Outbox/Search/time concepts covered; question/owner/deadline and safe abstraction required, nullable/deferred design only with explicit semantics/justification; no speculative schema |
| 11 — Bootstrap gate | PASS — explicit complete technical spike before feature development, exact evidence set, lockfile and revalidation after changed candidates; all runtime checks are future obligations |
| 12 — ADR revisit review | PASS — all 20 records reviewed as detailed below; no core decision reopened |

The document review explicitly distinguishes discovery freshness from commerce authority and queue acceptance from effect completion. It also closes the attachment/deletion time-of-check/time-of-use race using a transactional state claim, not only a last-second reference read. Remaining Phase 03 work includes numeric policy/lag/retention decisions, exact state/field/API definitions and acceptance fixtures; none is silently presented as a resolved business rule.

## Review of every ADR revisit condition

| ADR | Revisit condition reviewed / hardening result |
| --- | --- |
| [0001](../decisions/0001-first-party-ownership.md) | Retained unchanged: only explicit owner change of first-party ownership |
| [0002](../decisions/0002-modular-monolith.md) | Strengthened: measured ownership/scaling/deployment evidence, specific extraction boundary and transaction/operations cost |
| [0003](../decisions/0003-monorepo-and-application-boundaries.md) | Build/governance evidence retained; added pnpm/runtime support and unresolved workspace compatibility |
| [0004](../decisions/0004-storefront-framework.md) | Portability/performance/support retained; exact Next/React/Node/compiler failure after within-family remedies |
| [0005](../decisions/0005-admin-frontend.md) | Actual SSR/maintenance requirement, support loss or unresolved React/Vite/Router/compiler compatibility; preserve security separation |
| [0006](../decisions/0006-backend-framework.md) | Measured overhead/support plus failed Nest/Fastify/Node/compiler spike after supported fixes |
| [0007](../decisions/0007-primary-database.md) | Actual load/host/SLO and lifecycle evidence; PG/pg/Kysely/pg-boss compatibility gate |
| [0008](../decisions/0008-database-access.md) | Mapping/support/query/migration evidence; no silent access-layer replacement on bootstrap difficulty |
| [0009](../decisions/0009-api-style.md) | Retained: demonstrated client query diversity outweighs alternative API governance complexity; status aligned with review |
| [0010](../decisions/0010-contract-strategy.md) | Needed spec feature plus proven tool support; generator/Ajv/compiler support/compatibility, preserving single schema ownership |
| [0011](../decisions/0011-search-strategy.md) | Explicit relevance/typo/autocomplete latency/catalog-scale/operational capability evidence after SQL tuning |
| [0012](../decisions/0012-cache-strategy.md) | Redis only for measured unmet distributed ephemeral/cache/rate-limit needs; separate freshness proof before mutable caching |
| [0013](../decisions/0013-media-architecture.md) | Provider/file-class evidence plus Sharp/native-runtime support/security/spike failures; preserve metadata/lifecycle ownership |
| [0014](../decisions/0014-authentication.md) | Federation/provider/threat/lifecycle evidence; cookie/SameSite/CORS changes require flow/threat review |
| [0015](../decisions/0015-admin-authorization.md) | Retained: approved organizational scope/approval changes need richer policies; role labels never replace capabilities |
| [0016](../decisions/0016-background-jobs.md) | Execution mechanism requires measured contention/support/isolation evidence; outbox removal additionally needs formal same-transaction atomicity proof and updated ADR |
| [0017](../decisions/0017-deployment-model.md) | Actual host/load/operations/region and container/OS/OTel support constraints, not speculative orchestration |
| [0018](../decisions/0018-time-calendar.md) | Retained: confirmed calendar/zone/date-precision needs; preserve UTC authority; status aligned with review |
| [0019](../decisions/0019-language-runtime.md) | Explicit TypeScript 7.1+ stable API, lint/ecosystem, Next/Nest/build and no semantic/type regression conditions; Node lifecycle separately reviewed |
| [0020](../decisions/0020-payment-integrity.md) | Retained: confirmed provider/business sequencing/reconciliation evidence; trusted verification and idempotency mandatory; status aligned with review |

## Hardening verification and change scope

The worktree already contained the uncommitted original Phase 02 changes at the start of this correction task. A SHA256 inventory of all 199 tracked/untracked non-ignored files was captured before hardening and compared after it. This task changes **40 existing Markdown documents only**, adds/removes no files and leaves all scripts, preserved evidence and request bytes unchanged. The full Git diff still contains the original Phase 02's 55 expected changed/new paths; those earlier utility changes are not newly introduced by this documentation-only correction. No commit, dependency install, scaffold, schema, migration, runtime configuration or feature code was created here.

- `python scripts/validate-architecture.py`: PASS after hardening — 19 architecture documents, 20 ADRs, 41 original tasks, 97 mapped requirements, 23 question impacts and nine Mermaid structures; protected source/design/discovery checks passed.
- `git diff --check`: PASS. The expected-path review includes untracked files, which ordinary `git diff --stat` omits.
- Local Markdown target/table checks passed; a separate offline heading-fragment check also verified local anchor links. No external site crawl or package installation was used.
- Semantic review covered every follow-up requirement and ADR in the tables above. Structural Mermaid validation is not a rendered diagram or runtime transaction proof. Builds, DB connections/migrations, pg-boss/OTel startup, runtime security/failure tests and exact-version compatibility remain future Phase 03 design/Phase 04 execution obligations.

## Files updated by this hardening task

Architecture documents (16 existing files):

- [Architecture index](../architecture/README.md), [target architecture](../architecture/target-architecture.md), [domain ownership](../architecture/domain-architecture.md), [application boundaries](../architecture/application-boundaries.md).
- [Technology stack/matrix](../architecture/technology-stack.md), [research interpretation](../architecture/technology-research.md), [deployment gates](../architecture/deployment-architecture.md), [fitness rules](../architecture/fitness-rules.md).
- [Search/cache/outbox/jobs](../architecture/search-cache-jobs.md), [commerce data](../architecture/commerce-data-architecture.md), [API contracts](../architecture/api-contracts.md), [Storefront/SEO](../architecture/storefront-seo-architecture.md).
- [Admin/security](../architecture/security-architecture.md), [media consistency](../architecture/media-architecture.md), [Phase 03 input](../architecture/phase-03-input.md), [open-question impact](../architecture/open-question-impact.md).

ADRs: existing **0002–0020** (all 19 files linked individually in the review table), plus the [decision index](../decisions/README.md). ADR 0001 was reviewed and unchanged in this hardening task.

Project/validation documents: [AGENTS](../../AGENTS.md), [repository README](../../README.md), [project status](../project-status.md), and this validation record. Architecture evaluation, system context, requirement traces/definitions, original briefs and all source assets were retained.

## Reproduce

From repository root:

```text
python scripts/validate-architecture.py
git diff --check
git status --short
```

The architecture validator invokes Phase 01 offline validation with the explicit phase flag, checks local Markdown targets/table shape, requirements/questions/task/ADR coverage, original brief SHA256, expected changed/new paths, protected evidence, high-confidence credential patterns and absence of application manifests/scaffolds. It verifies Mermaid fences/types/labels structurally only; it does not render diagrams or prove semantic/runtime correctness. Do not run capture or summary generators merely to validate Phase 02.

No production dependencies, framework scaffolds, UI/API/auth/payment implementation, database schema/migration, search indexes or infrastructure configuration are permitted by this phase. Relevant implementation gates are designed in [deployment](../architecture/deployment-architecture.md) and [fitness rules](../architecture/fitness-rules.md).
