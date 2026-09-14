# Component state matrix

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
