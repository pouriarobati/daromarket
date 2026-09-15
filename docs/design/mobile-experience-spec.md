# Mobile experience specification

**Recovered Requirement:** RTL-first, readable mobile hierarchy, minimum 44 × 44 touch targets, persistent Search, Home/Search/Cart/Account navigation and full-screen filters (R01 §6/10, DES-02/04). **Current Recommendation:** behaviors below implement this direction while respecting actual feature availability. [Tokens](canonical-design-tokens.md) and [responsive contract](responsive-contract.md) define recommended bands; device names do not select business behavior.

| Area | Compact/tablet behavior | Keyboard, touch and failure requirements |
| --- | --- | --- |
| Shell | Identity/category access followed by highly visible Search; persistent bottom destinations only when operational; compact shell below wide | Labels plus icons, safe-area spacing, measured sticky heights; never overlap focus; no staff navigation |
| Search | Full-width labelled input when supported; bottom shortcut focuses the same input; submit and clear explicit | Preserve draft; Enter submits; keyboard must not hide action; service unavailable is not no-results. Public Search absent until separately authorized |
| PLP | Title/count, visible sort/filter entry, removable chips, readable cards and real pagination | Single count announcement after successful navigation; no swipe-only controls or client-only infinite list |
| Filters | Full-screen modal with heading/close, independently scrolling body, persistent Apply/clear area | Draft vs applied URL; Escape/cancel discard draft, Apply commits; trap/restore focus; failed request retains selections |
| ProductCard | Same information priority as desktop; two columns only above minimum readable card width, otherwise one | Full title, explicit price unit/status, 44px link area; no hover-only metadata; zero-stock link stays usable |
| PDP | Identity → contained primary image → concise facts/price/status → trust → detail sections | No sticky purchase CTA in current scope; thumbnail/zoom keyboard controls; full warnings available; long tables isolated rather than page overflow |
| Navigation drawer | From RTL inline-start, full dynamic height below wide | Named dialog, close/Escape, inert background, preserved scroll position; current category/ancestors identifiable |
| Touch controls | At least 44 × 44 CSS px including remove/close/icons; recommend 8px separation where targets are adjacent | Expanded hit regions cannot overlap; native controls plus visible labels; pointer cancellation and keyboard alternatives |

## Scrolling and focus — Current Recommendation

Use dynamic viewport height for overlays with a supported fallback; account for display cutouts and browser chrome. Scroll only the overlay body while modal, then restore previous page scroll. On-screen keyboard and text enlargement may disable sticky shell positioning when necessary to keep focused content fully visible. Do not freeze page body permanently after closing/resizing an overlay.

Document order, visual order and focus order must agree in RTL. Opening dialogs places focus at an appropriate heading/control; closing returns it to the visible trigger. If that trigger disappeared after a responsive change, use the equivalent visible control or main heading. Filter success returns to its trigger and announces count; navigating to another Product/page establishes the new heading context. Browser Back/Forward restores URL selections and browser history without unsolicited reset to page top.

## Test contract for later implementation

Representative recommended viewports: 320 × 800, 390 × 844, 768 × 1024, 1280 × 900; also landscape 844 × 390 and either side of 48/64/80rem at default font size. These are engineering tests, not recovered screens. Include 200% text resizing, 400% desktop zoom/320-CSS-pixel reflow, increased text spacing, reduced motion, long Persian/Latin content, keyboard navigation and a representative screen reader. At 320px the grid may become one column; horizontal page scrolling, clipped price/name, hidden focus or inaccessible drawers fail acceptance.

Verify actual keyboard-open and safe-area behavior on a representative mobile browser in the implementation phase; a desktop viewport screenshot alone is insufficient evidence. No mobile runtime/browser suite was executed in 06A.2.
