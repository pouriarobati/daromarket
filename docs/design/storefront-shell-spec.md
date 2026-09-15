# Storefront shell specification

**Recovered Requirement:** short header, prominent Search, categories, Account and Cart; mobile Home/Search/Cart/Account and persistent Search access (R01 §6/10, DES-04). **Current Recommendation:** the layout, sticky and focus rules below. Current architecture and [API availability](api-ui-mapping.md) govern which destinations can actually operate.

## Desktop target (wide: 64rem and above)

Header landmark contains text/approved brand identity linked to Home, flexible prominent labelled Search, then Account and Cart destinations. Search receives remaining width with a usable input and explicit submit. A separate named main navigation row exposes a bounded category hierarchy plus governed links; avoid the historical hundreds-of-links taxonomy dump. Desktop category disclosures use buttons and ordinary navigation links, not application-menu roles. Footer groups verified support/policy/identity links below main. The [Container](canonical-component-spec.md) sets common alignment and gutters.

Current Recommendation: only the primary header row is sticky at block-start; category row scrolls normally. No shrinking on scroll, automatic hide/reveal, duplicated Search or height animation. Sticky height is measured from rendered content so enlarged text still fits. If the header dominates a short/zoomed viewport, it returns to normal document flow. The focused skip link targets main; anchor/focus scroll offsets account for sticky content.

## Compact and tablet target (below 64rem)

Header uses two natural-height rows: identity/category-drawer button, then full-width labelled Search. Keep Search present rather than compressing it into an unexplained magnifier. The Search row is sticky only while it can leave the focused content visible. Bottom primary navigation has Home, Search, Cart and Account, each with text and icon, current-page indication, at least 44px targets and a safe-area bottom inset. It is public navigation only; Admin never inherits it.

Recommendation: bottom Search moves focus to the existing Search field (button semantics); Home/Cart/Account are real links. Do not create duplicate search inputs. On keyboard-open/focused-input layouts, remove the bottom bar from the visible editing area and reserve only its actual visible height; closing the keyboard restores it without jumping the page. It cannot obscure submit, focus, error messages or drawer controls. No scroll-direction hiding behavior. Add content bottom padding matching the rendered bar plus safe-area inset, not a magic constant.

## Navigation drawer and keyboard behavior

Recommendation: category navigation is a full-height modal drawer from inline-start (right in RTL) below wide. Use an accessible named dialog, explicit close button, heading, scrollable link body and background inertness. Opening focuses the heading/first meaningful control; Tab stays inside; Escape/backdrop close restores trigger focus. Expanded category groups use disclosure buttons with aria-expanded/controls and real child anchors. Keep active ancestors expanded where helpful; route navigation closes the drawer and establishes the new page heading context.

Lock background scroll while preserving its previous position; only the drawer body scrolls. Do not trap the browser Back action unnecessarily. Opening a navigation drawer does not invent a route/history entry. At a resize to desktop close the obsolete modal, remove scroll locks and place focus on the corresponding visible navigation element or main heading. Never leave focus in a hidden compact trigger.

## Current capability gate

| Destination / content | Phase 05 support | Safe delivery rule for 06C |
| --- | --- | --- |
| Home and categories | Root + storefront.navigation / route/category | Render real current paths and labels; no route renaming or production fake menu arrays |
| Search | No public Search operation/results route | 06C can deliver shell composition and a noninteractive search-unavailable notice; omit bottom Search shortcut until an authorized working endpoint/route exists. Do not ship an enabled no-op input or redirect Search to a category and call it search. Full recovered search behavior is a tracked functional dependency |
| Cart | No Cart implementation | Omit active Cart entry/count; component slot documented only. Separate commerce authorization required |
| Account | No customer identity/account | Omit active Account entry; never link it to staff login |
| Support/policies | Only real approved NavigationView.links/content where available | Show verified links; omit missing optional destinations, track production content gate |
| Logo/identity | No recovered logo binary | Use existing Daromarket text identity; no invented seal, logomark or rebrand |

The four-destination mobile target is defined; a partial shell release must declare which functional gates remain and cannot claim the full target complete. Missing Search does not block 06B foundations. 06C scope must explicitly choose supported shell delivery or separately authorize Search dependencies before full acceptance.

## Failure, SEO and acceptance

Preserve main content if independently loaded navigation fails; show a restrained navigation error/retry with Home still reachable. A primary Product/page failure retains real 404/503 behavior. All available category/Product/footer links are real anchors in server HTML, including drawer content; avoid loading destinations only after a client click. No credentials/private configuration reach the shell. Verify keyboard focus/return, enlarged labels, 320px reflow, landscape/keyboard/safe-area overlap, scroll restoration and link status in 06C. See [mobile](mobile-experience-spec.md), [SEO](seo-design-review.md) and [implementation plan](../implementation/design-implementation-plan.md).
