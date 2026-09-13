# Phase 03 requested validation checks

Historical Phase 03 checklist (2026-09-11); the former gate references below are preserved as history and superseded by [Phase 03.5 revalidation](phase-03-5-validation.md). These are documentation reviews, not executed runtime tests. PASS means the specified invariant is explicitly represented; business-dependent implementation readiness is separately FAIL in [validation](phase-03-validation.md). Test scenarios below become future integration tests only after authorization.

| Check | Review result | Concrete evidence / later adversarial scenario |
| --- | --- | --- |
| T03-01 | PASS | [Product and SKU](../domain/catalog.md) are separate roots; reject wrong option combination |
| T03-02 | PASS | [Pricing](../domain/pricing.md) timeline is separate from Product; no direct product price patch |
| T03-03 | PASS | [Inventory](../domain/inventory.md) owns balances/movements; no product.stock |
| T03-04 | PASS | [Order](../domain/order.md) copies immutable title/option/address/money; later catalog edit cannot rewrite history |
| T03-05 | PASS | [Payment](../domain/payment.md) intent/attempt/evidence separate; coordinator prevents cyclic owner imports |
| T03-06 | PASS | trusted provider verification required; browser success/callback hint cannot mark paid |
| T03-07 | PASS | [Concurrency](../data/concurrency.md) account locks/conditional updates; two last-unit claims cannot both succeed |
| T03-08 | PASS | timeline root version/lock and full immutable revision prevent stale price overwrite/overlap |
| T03-09 | PASS | [Permissions](../security/admin-permissions.md) checked in server transaction; customer realm denied |
| T03-10 | PASS | [Audit](../domain/audit.md) commits with privileged change; failure rolls back change |
| T03-11 | PASS | [Media](../domain/media.md) quarantine/partial processing/failure/retry/retire guard; no ready partial manifest |
| T03-12 | PASS | [Outbox](../contracts/events.md) envelope/required deliveries use producer's same transaction/connection |
| T03-13 | PASS | pg-boss enqueue after commit is execution, not the durability boundary |
| T03-14 | PASS | consumer effect plus unique receipt atomic; external unknown send reconciles |
| T03-15 | PASS | [Search](../contracts/search.md) only candidate projection; authoritative filters/counts/price/availability |
| T03-16 | PASS | fa-search-v1 NFC/yekaf/digits/whitespace/ZWNJ examples plus negative overfold cases |
| T03-17 | PASS | synchronous ordinary projection zero committed lag; inactive rebuild barrier, breach/retry/dead-letter metrics |
| T03-18 | PASS | [Constraints](../data/constraints.md) maps DB CHECK/FK/unique versus serialized cross-row rules and explicit physical gates |
| T03-19 | PASS | [Admin catalog](../api/admin/catalog.md), [commerce](../api/admin/commerce.md), [content](../api/admin/content.md), [access](../api/admin/access.md) specify critical operations; inventory account registration remains a declared policy blocker |
| T03-20 | PASS | documentation plus offline stdlib validator only; no framework/runtime/API/UI/migration artifact |
| T03-21 | PASS | [Question disposition](../requirements/open-questions.md#phase-03-disposition) labels all unanswered policy and deadlines; no silence-as-approval |
| T03-22 | PASS | [Traceability](../requirements/traceability.md#phase-03-design-trace) includes 97 rows, preserving original evidence/definitions |
| T03-23 | PASS | offline local link/anchor and Markdown table verification; result recorded in validation report |
| T03-24 | PASS | git diff --check plus untracked-document whitespace checks; result recorded in validation report |
