# Missing production states

## Phase 06A.2 canonical handoff

[Canonical component states](component-state-matrix.md) and [component specifications](canonical-component-spec.md) now supply recommended treatments for the states below. The historical Design Available=No column means no approved final screenshot; it no longer means there is no canonical behavior specification. Current implementation limitations are preserved. No new state is claimed implemented, clinically approved or visually certified.

## Original Phase 06A evidence

**Design Available: No (Missing approved source) for every row.** Current implementation is read-only source inspection plus historical [Phase 05 validation](../testing/phase-05-validation.md), not a new runtime test. [Admin](../../apps/admin/src/CommerceApp.tsx), [Storefront](../../apps/storefront/src/CommerceDocument.tsx) and [operations](../implementation/phase-05-operations.md) are the references.

| State | Required? / surface | Design Available? | Current Implementation? | Future Design Requirement? |
| --- | --- | --- | --- | --- |
| Initial loading | Yes, Admin session/editor and later client interactions | No | Session/editor status text; public page SSR waits | Identify region, announce status; approved visual treatment Missing |
| Partial loading | Yes where independent reads occur | No | Multiple Admin reads; generic errors; no complete region-level UX | Distinguish pending/failed/loaded sections without implying stale facts are current |
| Empty | Yes, Catalog/PLP/history | No | Empty Product/category/history messages | Contextual explanation/recovery; distinguish lack of permission from no data |
| No results | Yes, current Admin search; future public Search | No | Admin empty list text; no distinct public Search UI | Query-aware no-result message; never fabricate matches |
| Validation error | Yes, all forms | No | Native input constraints + generic mapped ValidationError | Associate safe API field errors/instructions, preserve user draft |
| API error | Yes | No | Admin alert/status + request ID fallback; Storefront throws to gateway | Safe retry/recovery, distinguish critical from optional failure |
| Permission denied | Yes, staff actions/reads | No | API 403, gated controls, generic denied mutation message | Denied region/page/action without leaking private resource or grant details |
| Authentication expired | Yes, staff | No | API expiry; AuthenticationRequired message; initial session failure shows login | Explain reauthentication and context recovery; never persist credentials or sensitive drafts insecurely |
| Concurrency conflict | Yes, owner writes | No | API 412/409; message asks to refresh | Review current version/reconcile draft; never silently overwrite or resubmit changed command |
| Zero inventory | Yes, public/Admin | No | Public unavailable text (L04), zero account/adjustment (L02); publication allowed | Distinct unavailable state and informational Product access |
| Unknown inventory | Yes, absent account | No | API unknown availability and UI fallback | Distinguish unknown from zero; no inferred in-stock badge |
| Unavailable Product | Yes | No | Unpublished/missing Product returns 404; published zero-stock stays visible | Separate missing/non-public from valid informational unavailable Product |
| Missing price / unresolved payable | Yes | No | Base-price unavailable text; consumerPayable null; purchase inactive | Never show free/zero/final total or fabricated Offer |
| Media processing | Yes | No | Pending/quarantine/processing text, bounded polling and check/attach | Explain upload accepted vs ready; maintain recovery context |
| Media processing failed | Yes | No | Failed status and generic action error; safe backend failureCode | Distinguish replace-invalid-source from authorized operational retry |
| Media upload failed | Yes | No | Generic failure; pending state may remain | Explain failed transfer vs processing; safe retry/new intent per actual lifecycle |
| Stale Product edit | Yes | No | Versioned update rejected; refresh instruction; no draft merge UI | Preserve/reconcile local draft explicitly without new write bypass |
| 404 | Yes, public and Admin navigation | No | Public not-found + correct status; Admin L01 routing fallback | Realm-appropriate recovery and meaningful heading |
| 503 / temporary unavailable | Yes, critical authoritative read | No | Gateway real no-store 503, no stale Product fallback | Clear retry path; retain real status and no-store |
| Search unavailable | Yes when Search is authorized | No | No public Search endpoint/screen; projection errors fail safely | Distinct unavailable vs no-results; no stale price/count fallback |
| Offline / network failure | Yes for client writes; public browser navigation limited by browser | No | Generic network message; no service worker/offline catalog | Safe retry with actual command/idempotency semantics; no offline sale or stale offer authority |
| Rate limited | Yes, auth/API | No | API Retry-After, generic mapped message | Explain retry timing/accessibly; no uncontrolled repeated submission |
| Publish blocked / warnings | Yes, Admin | No | Readiness issues/warnings and server recheck | Separate blockers/advisories and links to owner fields; do not add stock/Brand/custom SEO blockers |
| Save success / busy / disabled | Yes, forms | No | ActionForm disables fieldset and emits status/success | Retain context, keyboard/focus and meaningful save outcome |

This is a behavior checklist for later source/state design; no layouts, copy system, colors, icons or interactions are visually invented. See [component states](component-state-matrix.md) and [current vs target](current-vs-target-ui.md).
