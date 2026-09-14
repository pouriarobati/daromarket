# Testing and verification

Current documentation phase: [Phase 06A validation](phase-06a-validation.md) and [future visual regression strategy](visual-regression-strategy.md). Run `python scripts/validate-phase06a.py` for local documentation/design consistency and preserved runtime/dependency/source bytes. This does not approve absent visual sources or repeat historical runtime tests. Use the smallest reliable change-level scope; full suites remain defined milestone/high-risk gates.

Phase 04 adds executable foundation checks. Use [Phase 04 validation](phase-04-validation.md), [ADR conformance](architecture-conformance-phase-04.md) and the root README commands for current runtime work. Previous phase validators and reports retain their historical scopes.

Historical contract verification is [Phase 03 validation](phase-03-validation.md) and [24-check review](phase-03-task-checklist.md), using `python scripts/validate-domain-contracts.py`. Offline integrity checks do not approve business policy or prove runtime behavior; current implementation readiness is PASS after [Phase 03.5 revalidation](phase-03-5-validation.md);23 closure checks and24 [pseudo-test cases](phase-03-5-contract-cases.md) cover the updated contracts. That historical document does not claim runtime readiness; current Phase04 runtime evidence is recorded separately.

See [Phase 02 validation](phase-02-validation.md) and [41-task checklist](phase-02-task-checklist.md) for architecture coverage; [Phase 01 validation](phase-01-validation.md) and [25-task checklist](phase-01-task-checklist.md) preserve discovery evidence gaps. Offline repository checks use the [documented scripts](../../scripts/README.md).

Future implementation tasks must establish checks appropriate to the approved stack and changed behavior, including the [non-functional acceptance requirements](../requirements/non-functional-requirements.md). Recorded requirements are not evidence of passing implementation tests.


Phase04 final result: PASS.13 Node tests (11 unit/tooling/component plus2 integration), strict compiler/lint, canonical contract generation, production builds and Chromium E2E passed after complete spike removal and clean installation. Hosted Actions was not run; the workflow uses the same locally verified portable commands. Production/design/business gates remain explicit.

Current Product-slice evidence: [Phase 05 validation](phase-05-validation.md), [architecture conformance](architecture-conformance-phase-05.md), and [operations](../implementation/phase-05-operations.md). Earlier phase reports retain their historical scopes.
