# Discovery and repository scripts

Phase 06A: [validate-phase06a.py](validate-phase06a.py) checks current design handoff documents/links/anchors, manifest and coverage, API references, protected input bytes, unchanged runtime/dependency scope, optional local screenshot hashes and `git diff --check`. It uses Python standard library and Git only. Historical validators retain their earlier immutable-document/change scopes; do not weaken them for authorized Phase 06A design-document updates. No runtime test, install, database or network is invoked.

These scripts use the existing Python standard library only. They are documentation/evidence utilities, not application code and not a choice of the future runtime.

For evergreen CI repository integrity, run [validate-repository.py](validate-repository.py). It checks current local Markdown links/fences, the fixed app/package roots, versioned API namespaces and `git diff --check` without rewriting or weakening any historical phase snapshot. Phase validators below remain evidence-bound to their original change scopes.

For the current Phase 03 / Phase 03.5 working tree run `python scripts/validate-domain-contracts.py`. It invokes the existing offline evidence/link checks, preserves Phase 02 architecture/ADRs against `30c0f33`, validates 97 design mappings, 23 question dispositions, critical operations/capabilities/events/table coverage, heading anchors and tracked/untracked whitespace. Its offline PASS reports documentation integrity and derives contract-entry readiness from current A/B question classes; the23 closure checks and24 pseudo-test cases do not prove runtime behavior. It preserves the original Phase 03 FAIL as history and validates the owner-approved closure/source hash. No dependencies, database or network are used.

- [validate-domain-contracts.py](validate-domain-contracts.py): current Phase 03 offline coverage and preservation check.

Historical Phase 02 checks below retain their original changed-path allowlist and are intended for that phase's baseline. Do not weaken them to accept Phase 03 documents. `summarize-discovery.py` regenerates historical discovery/trace artifacts and would overwrite later appended design trace; do not run regeneration during Phase 03 without preserving those additions.

For Phase 02 validation, run `python scripts/validate-architecture.py`. It verifies architecture/task/ADR/requirement/question coverage, expected Git paths and protected evidence, and invokes `validate-discovery.py --phase-02` without network requests. The flag permits explicitly authorized AGENTS/architecture/ADR edits while retaining original source/design guards; the historical default stays strict. Requirement matchers in both the validator and summary generator now cover existing alphanumeric A11Y/I18N IDs, so later regeneration retains all 97 requirements.

- [validate-architecture.py](validate-architecture.py): offline Phase 02 architecture and preservation checks; no app toolchain or network. Mermaid verification is structural, not rendered.

- [capture-current-site.py](capture-current-site.py): bounded public GET capture from an explicit plan. Read [methodology](../docs/discovery/methodology.md) and current robots first. It refuses unsafe action URLs and preserves existing evidence IDs.
- [summarize-discovery.py](summarize-discovery.py): offline generation of the CSV URL inventory, crawl summary, human inventory and requirements traceability from captures/registers.
- [validate-discovery.py](validate-discovery.py): offline documentation links, required artifacts, evidence consistency, traceability and script syntax checks.
- [inspect-cart-session.py](inspect-cart-session.py): already-executed, explicitly authorized temporary-cart observation. Uses an in-memory cookie jar and three ordinary product/cart POSTs (add/update/remove), retrieves checkout with GET only, verifies cleanup, and discards cookies. It refuses to repeat when its evidence directory exists. This is not part of offline checks; see the [session record](../references/current-site/cart-session/README.md).

Run offline checks from the repository root:

```text
python scripts/validate-domain-contracts.py
git diff --check
git status --short
```

A capture command such as `python scripts/capture-current-site.py references/current-site/plan-01.json` requires public network access. Existing records are skipped without a new request. Never repurpose it for form submissions, account creation, purchases, payments, or an unbounded crawl.

## Phase 04 foundation

Current runtime commands are documented in [README](../README.md). [foundation/run.mjs](foundation/run.mjs) orchestrates all required workspaces; [foundation/boundaries.mjs](foundation/boundaries.mjs) enforces imports and configuration ownership. [validate-foundation.py](validate-foundation.py) checks protected input hashes, links, private-path exclusions and technical-only scope. Earlier validators retain historical change scopes and must not be weakened to accept runtime files.

## Phase 05 Product slice

[validate-phase05.py](validate-phase05.py) verifies protected source bytes, Git filtering, documentation links and authorized scope. [foundation/validate-migrations.mjs](foundation/validate-migrations.mjs) verifies clean/upgrade application schema and runtime boot in a guarded test namespace. The root full gate now includes the real commerce integration and Chromium E2E. See [operations](../docs/implementation/phase-05-operations.md) for local setup, deliberate staff provisioning and recovery.

## Phase 06 Storefront

[validate-phase06g.py](validate-phase06g.py) is the current supported-Homepage offline gate. It freezes dependencies/API/backend and completed Product/PLP/PDP surfaces against the 06F baseline, checks direct API-ordered Category rendering, unsupported-module omission, local documentation links/anchors and `git diff --check`. Runtime/browser evidence remains separate in [Phase 06G validation](../docs/testing/phase-06g-validation.md).

[validate-phase06f.py](validate-phase06f.py) retains the informational-PDP scope against the completed 06E baseline; [validate-phase06e.py](validate-phase06e.py) retains the supported-PLP scope against 06D. Historical Phase 06A–06G validators retain their original phase scope and must not be weakened to accept later changes.

## Phase 07 Public Search

[validate-phase07.py](validate-phase07.py) is the current product-only Public Search scope/preservation gate against the completed 06G baseline. It freezes dependencies, Admin and completed Product/PLP/PDP/Home surfaces; restricts the API/database changes to the Search capability and migration 0006; verifies `fa-search-v1`, owner hydration, SSR `noindex` Search UI and the dedicated browser harness; and runs `git diff --check`. Runtime evidence is recorded in [Phase 07 validation](../docs/testing/phase-07-validation.md).

## Phase 08 Product Discovery Sorting

[validate-phase08.py](validate-phase08.py) is the bounded server-side price-sorting scope/preservation gate against the finalized Phase 08 baseline. It freezes dependencies, migrations, Admin and existing ProductCard/PDP/Home/Shell behavior; requires exact `priceAsc`/`priceDesc` OpenAPI enums, current enabled-SKU owner-price ordering, SSR URL-state/SEO guards, integration assertions and browser evidence; and runs `git diff --check`. Runtime evidence is recorded in [Phase 08 validation](../docs/testing/phase-08-validation.md).

## Phase 09 Brand PLP

[validate-phase09.py](validate-phase09.py) is the bounded Brand archive/listing scope/preservation gate against the completed Phase 08 baseline. It freezes dependencies, migrations, Admin, Search retrieval, Phase 08 sort components and existing ProductCard/PDP/Home/Shell commercial presentation; requires the Brand endpoint/schema, published Product owner query, Storefront Brand route dispatch, SSR listing/SEO behavior, integration assertions and browser evidence; and runs `git diff --check`. Runtime evidence is recorded in [Phase 09 validation](../docs/testing/phase-09-validation.md).

## Phase 10 Homepage Brand Discovery

[validate-phase10.py](validate-phase10.py) is the bounded Homepage Brand-discovery preservation gate against the completed Phase 09 baseline. It freezes API/backend/database/dependencies and completed Product/PLP/PDP/Search/Brand PLP surfaces; requires direct API-ordered Brand rendering with supplied paths, no clientification/merchandising fabrication, responsive token reuse and browser evidence; and runs `git diff --check`. Runtime evidence is recorded in [Phase 10 validation](../docs/testing/phase-10-validation.md).

## Phase 11 Technical SEO

[validate-phase11.py](validate-phase11.py) is the bounded Product/Category/Brand sitemap/robots scope and preservation gate against the completed Phase 10 baseline. It freezes dependencies, migrations, Admin and existing commercial presentation; requires API-owned active/indexable/public route eligibility, deterministic 10,000-URL partitions, dynamic no-store Storefront XML/robots routes, Phase 10 Brand-navigation production closure, integration/browser evidence and `git diff --check`. Runtime evidence is recorded in [Phase 11 validation](../docs/testing/phase-11-validation.md).

## Phase 12 Brand Facet / Filter

[validate-phase12.py](validate-phase12.py) is the bounded single-select Brand facet/filter preservation gate against the completed Phase 11 baseline. It freezes dependencies, migrations, Admin, ProductCard/PDP, Technical SEO sitemap authority and commercial owner modules; requires exact `brandId` OpenAPI state, disjunctive Brand counts, selected-zero recovery, SSR URL/SEO guards, integration assertions and browser evidence; and runs `git diff --check`. Runtime evidence is recorded in [Phase 12 validation](../docs/testing/phase-12-validation.md).

## Phase 13 SEO Migration / Redirect Map

[generate-phase13-redirect-map.py](generate-phase13-redirect-map.py) deterministically converts the preserved 89-row Phase 01 URL inventory into the evidence-bound redirect disposition register at [phase-13-redirect-map.csv](../docs/seo/phase-13-redirect-map.csv). [validate-phase13.py](validate-phase13.py) verifies one-for-one inventory coverage, freezes API/database/commerce surfaces, permits only the observed-equivalent `/sitemap_index.xml` application redirect, and runs `git diff --check`. Runtime evidence is recorded in [Phase 13 validation](../docs/testing/phase-13-validation.md).

## Phase 14 Launch Preflight

[foundation/launch-preflight.mjs](foundation/launch-preflight.mjs) validates static release/container/env-inventory/SEO-cutover invariants and keeps the machine-readable Class-D blocker registry synchronized with the current question disposition. `pnpm launch:preflight -- --environment` additionally validates a supplied production environment through the compiled API config path without dependency connections. `--assert-launchable` is intentionally non-zero while blockers remain open. [validate-phase14.py](validate-phase14.py) freezes commerce/Storefront/Admin/migrations/dependencies, checks package-script-only root changes, blocker synchronization, environment/security hardening and the expected blocked launch assertion. Runtime evidence is recorded in [Phase 14 validation](../docs/testing/phase-14-validation.md).

## Phase 15 Staging / Recovery

`staging:smoke` runs the explicit GET-only staging health/readiness, noindex and SEO continuity checks from [staging-smoke.mjs](foundation/staging-smoke.mjs). It requires `DARO_STAGING_CONFIRM=staging` plus distinct Storefront/API/Admin origins; optional ingress authorization is read from environment and never printed.

`recovery:rehearsal` runs [recovery-rehearsal.mjs](foundation/recovery-rehearsal.mjs) only against the local `postgres-test` service. It dumps `daromarket_test`, restores to a temporary guarded rehearsal DB, compares critical counts/readiness/FK state and cleans up.

[validate-phase15.py](validate-phase15.py) freezes application/data/infrastructure/dependency scope and verifies the safety markers for both tools. Runtime evidence is recorded in [Phase 15 validation](../docs/testing/phase-15-validation.md).
