# Component state matrix

## Canonical state behavior — Phase 06A.2

The following styles are **Current Recommendation** from [semantic tokens](canonical-design-tokens.md), not recovered screenshots. They supersede the old claim that missing states cannot be specified. The original applicability matrix remains below as history; canonical component semantics resolve its U values when a behavior is adopted. No state is claimed Shown in a final source.

| State | Canonical treatment | Semantics / important components |
| --- | --- | --- |
| Default | surface + primary text; controls use control-border; primary Button brand/on-brand | Native resting state, no selection implied |
| Hover | Primary action brand-hover; neutral action surface-subtle; text link underline | Only hover-capable pointers; no critical information revealed only here |
| Focus-visible | 3px focus outer ring + 2px surface separator, forced-colors outline fallback | Every focusable link/control; never clipped, hidden by sticky bars or replaced by hover |
| Active / pressed pointer | brand-active for primary action; inset selected treatment for neutral | Transient pointer/key activation does not imply aria-pressed |
| Pressed toggle | trust-surface with brand text/border + clear indicator | aria-pressed only for real toggle Buttons, not checkbox/radio/disclosure |
| Selected / checked / current | trust-surface, strong border/check/underline plus text | Native checked for inputs, aria-selected for tabs, aria-current for route/page; selection visible without color alone |
| Expanded | Same palette plus directional indicator | aria-expanded on disclosure; open details native state; no new page-local color |
| Disabled | disabled-surface/text with explicit explanation where needed | Native disabled on command/field; omit nonexistent links; unavailable Product links remain enabled |
| Loading | Keep footprint/label, named Loading status and aria-busy on region; decorative Skeleton | Only pending operations; no per-card announcements; limit disabled scope to affected mutation |
| Error | danger text/border/surface + actionable inline message | aria-invalid/described-by for field; summary after failed submit; safe error, not color alone |
| Success | success pair + confirmed text | Polite status after actual API success; no optimistic publish/stock/price claim |
| Empty | Neutral heading/text with relevant recovery action | Valid zero items; distinguish no results, no records and permissions/error |
| Unavailable | Neutral Availability text; warning pair for unknown state if helpful | Published zero-stock Product stays full-color, linked and readable; no red error or purchase action implied |

### Required canonical scenarios

| Component family | Required state coverage |
| --- | --- |
| Buttons / icon commands / form fields | Rest, hover, focus, activation, disabled; request busy/error/success at form; toggle/checked only if meaningful |
| Navigation / breadcrumb / pagination | Rest, hover, focus, current; disclosure open/close; pagination boundaries without fake disabled anchors |
| Filters / sort / chips | Applied selection, draft, apply pending, no options/results, failure, clear/remove, browser Back restoration |
| Dialog / FilterDrawer / navigation drawer | Closed/open, entry/trapped/return focus, scroll body, resize cleanup, busy/error when applicable |
| ProductCard / Price / Availability / ProductImage | Present/absent optional fields, price unavailable, available/zero/unknown stock, failed image and valid informational link |
| Tabs / Accordion / TrustBlock / Alert | Correct selected/expanded semantics; verified/partial trust data; noncritical advisory vs actionable failure |
| Skeleton / Loading / EmptyState / ErrorState / Toast | Actual pending vs empty vs failed request, reduced motion, safe outcome and dismiss timing; no fabricated commerce data |

Inputs with errors keep error messaging while focused; focus ring remains visible in addition to error border. Selected/disabled states must not shift geometry. Do not dim an entire region when only one control is unavailable. See [missing production states](missing-states.md) for current implementation limitations and [component spec](canonical-component-spec.md) for each control's behavior.

## Historical applicability review

**Approved source states shown: 0.** `R` = **Not Shown but Required** for the described behavior if introduced; `N` = **Not Applicable** to that control's semantics; `U` = **Unknown** until approved interaction scope is supplied; `S` = **Shown** in an approved source (unused). These labels concern approved sources only. Functional busy/success/checked/error states in Phase 05 are documented separately in [inventory](component-inventory.md).

No missing state has been visually designed. Optional controls (including overlays, filters and advanced SKU selectors) do not become implementation requirements merely by appearing here. “Active” means transient activation; “pressed” is persistent toggle-button state, not a substitute for selected/checked. Native checkbox/radio/switch use selected here to cover checked state; `aria-pressed` is not their semantics.

| Component / behavior | default | hover | focus-visible | active | pressed | selected | disabled | loading | error | success | empty |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Button | R | R | R | R | N | U | R | R | R | R | N |
| IconButton | R | R | R | R | N | U | R | R | R | R | N |
| Desktop Navigation links | R | R | R | R | N | U | U | U | N | N | N |
| Mobile Navigation links | R | R | R | R | N | U | U | U | N | N | N |
| Mega Menu trigger | R | R | R | R | N | R | R | U | U | N | U |
| Breadcrumb links | R | R | R | R | N | U | U | U | N | N | N |
| Text Input | R | R | R | R | N | R | R | R | R | U | R |
| Search Input | R | R | R | R | N | R | R | R | R | U | R |
| Textarea | R | R | R | R | N | R | R | R | R | U | R |
| Select | R | R | R | R | N | R | R | R | R | U | R |
| Checkbox | R | R | R | R | N | R | R | R | R | U | R |
| Radio | R | R | R | R | N | R | R | R | R | U | R |
| Switch | R | R | R | R | N | R | R | R | R | U | R |
| ProductCard links | R | R | R | R | N | U | U | U | N | N | N |
| QuantitySelector | R | R | R | R | N | R | R | R | R | U | R |
| SKU/Variant Selector | R | R | R | R | N | R | R | R | R | U | R |
| Tabs | R | R | R | R | N | R | R | R | R | U | R |
| Accordion | R | R | R | R | N | R | R | U | U | N | U |
| Tooltip trigger | R | R | R | R | N | R | R | U | U | N | U |
| Interactive Chip | R | R | R | R | R | R | R | R | R | U | N |
| Linked Tag | R | R | R | R | N | U | U | U | N | N | N |
| Modal | R | N | R | N | N | U | U | U | U | N | U |
| Drawer | R | N | R | N | N | U | U | U | U | N | U |
| Dropdown trigger/items | R | R | R | R | N | R | R | R | R | U | R |
| Popover | R | N | R | N | N | U | U | U | U | N | U |
| Pagination controls | R | R | R | R | N | R | R | R | R | N | R |
| FilterGroup controls | R | R | R | R | N | R | R | R | R | U | R |
| SortControl | R | R | R | R | N | R | R | R | R | U | R |

For an action button, “selected” is Unknown until selection is actually its function, not a forced state on every submit. Loading/error/success normally belong to its request region/ActionForm rather than a colored button alone. Links do not acquire disabled/loading behavior automatically; determine whether the associated navigation or data region owns it. Overlay focus denotes focus inside/at its entry target, not making every dialog container a tab stop.

Noninteractive Price/DiscountPrice, ProductImage, Badge/StockState, Divider, Header/Footer containers, Skeleton/Spinner and state-message shells do not have hover/focus/pressed/selected semantics unless made interactive. Their required data/loading/empty/error conditions are specified in [missing states](missing-states.md). New interactions must add a matrix row and approved source evidence; no hidden assumption of a final hover, animation or error style is allowed.
