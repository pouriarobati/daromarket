# Admin operational UX principles

**Admin Final Visual Design: Missing.** This document defines durable **Current Recommendations** grounded in the existing Phase 05 workflows and **Current Contracts** linked below. It does not define a final Admin palette, dashboard layout, mobile navigation artwork or approved mockup. Storefront source coverage cannot approve Admin visuals.

| Principle | Operational requirement / recommendation | Authority and acceptance |
| --- | --- | --- |
| Desktop productivity first | Organize by operational task and owner; compact but readable forms; collapsible histories on demand | Existing CommerceApp owner sections; no crowded dashboard or speculative new operations |
| Separate staff realm | Staff sidebar/hamburger navigation in a later design; never public bottom bar or customer Account login | Current Identity/session/CSRF/Origin contract; [permissions](../security/admin-permissions.md) |
| Efficient forms | Persistent labels, units and instructions; logical field order; inline safe field errors and a linked summary | Current owner schemas remain authoritative; preserve draft on failure |
| Explicit save state | Per-owner dirty/saving/saved/error state; only report saved after API confirmation; show new authoritative version | Product save cannot silently combine price, Inventory, Media or SEO writes |
| Permission visibility | Show only permitted actions or explain safe unavailability; recheck current grants on server | UI gating supplements RBAC; do not expose private resources/reasons through disabled fields |
| Product Publish Readiness | Distinguish blockers from warnings; link safe issue paths to relevant owner forms; re-evaluate after changes | product-publish-v1: zero stock, optional Brand/custom SEO and unresolved tax are not new blockers; publish command rechecks |
| Inventory adjustment | Show current balance/unit and explicit delta/reason; distinguish absent account from zero; show resulting server balance | Inventory owner version and immutable movements; no raw stock overwrite or reserved edit |
| Price history | Show current canonical amount, labelled input/display unit, saved policy/version and immutable revision history | Pricing/Money owner; no Number arithmetic, scheduling invention or final-payable claim |
| Media lifecycle | Distinguish transfer, quarantine, processing, ready, failed and retirement; upload acceptance is not readiness | Media owner; safe retry/check/attach and hold/reassignment guards preserved |
| Auditability | Preserve attributed reasons and operation outcomes; show authorized safe history; never mutable audit fields | Audit reads require actual capabilities/purpose; general audit UI remains later scope |
| Unsaved-change protection | Warn before navigating away from dirty owner forms; offer stay/discard; preserve local draft for explicit conflict reconciliation | No credentials or sensitive drafts in localStorage; new saves use new reviewed command semantics, not blind replay |
| Destructive actions | Explicit confirmation names resource/action/consequence for archive/unpublish/detach/retire where warranted; require reasons per API | Distinguish detach from physical delete; no deletion bypass; no confirmation needed for ordinary reversible field edit |
| Concurrency and session expiry | Explain 412/409 and offer current-state comparison; prompt safe reauthentication without silently resubmitting a mutation | Staff authorization before replay; preserve idempotency semantics and privacy |
| Errors and focus | Move failed-submit focus to summary, link affected fields, preserve valid input; keyboard-accessible history/disclosures | Safe Problem Details only; no provider/SQL/credential leakage |

These rules extend operational UX planning, not current runtime coverage. Existing generic validation, refresh-on-conflict, bounded references and Media polling limits stay recorded in [current vs target](current-vs-target-ui.md). Later Admin implementation requires its own visual brief and authorization; no universal maker/checker or new permission model is introduced. See [domain mapping](domain-ui-mapping.md) and [API mapping](api-ui-mapping.md).
