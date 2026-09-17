# Canonical component specification

Version 1.0 · Phase 06A.2. Component contracts below are **Current Recommendation** unless a row cites an R01 recovered requirement. They specify behavior for future authorized implementation, not implemented components or new APIs. Shared requirements: [tokens](canonical-design-tokens.md), [states](component-state-matrix.md), [accessibility](accessibility-review.md), [RTL](rtl-guidelines.md). [Inventory](component-inventory.md) preserves actual Phase 05 usage separately.

## Shared component boundary

Components receive typed public DTO fields or authorized staff form state through existing clients. They may format, disclose, select IDs and manage drafts/request status. They may not compute selling prices, discounts, stock, publication readiness, sale eligibility, filters/counts or permissions. [Current API mapping](api-ui-mapping.md) distinguishes executable operations from planned contracts. Public navigation and Admin navigation remain separate compositions.

Use native HTML first. Every interactive component has a visible/programmatic name, logical focus order, 44px minimum targets, focus-visible and relevant disabled/busy/error behavior. Do not apply hover/pressed semantics to noninteractive containers. State words below reference the common matrix; selected and expanded use their own native/ARIA semantics, not indiscriminate aria-pressed. All components inherit fa/rtl and logical spacing; isolated Latin identifiers preserve bytes.

## Foundations

| Component | Responsibility / semantic HTML | States | RTL / responsive / accessibility | Domain/API authority |
| --- | --- | --- | --- | --- |
| Container | Bounded page content; div or caller-selected section/main, never duplicate main | Default | Logical centering/gutters/max width from tokens; min-width 0; no horizontal page overflow | None |
| Stack | Vertical rhythm between related elements; div/section/list as context requires | Default | Gap tokens; DOM order is visual/read order; variable text height | None |
| Cluster | Inline related controls/metadata; div/list | Default, wrapping | Wrap at all widths; preserve meaningful order; no forced nowrap across labels | None |
| Grid | Product/section layout; ul/li for collection, articles for products | Populated, empty, busy region | Column rules from responsive contract; list order never changed in CSS | API items/order; no client sorting |

## Navigation

| Component | Responsibility / semantic HTML | Required states | RTL / responsive / accessibility | Domain/API authority |
| --- | --- | --- | --- | --- |
| Header | Site identity, Search and high-priority access; header landmark | Normal, sticky, navigation unavailable | Compact vs wide shell; skip link before repetitive navigation; no staff links in public account entry | NavigationView and real feature availability; R01 §6/10 |
| Main Navigation | Category/section navigation; named nav, ul, anchors; button disclosures only where children exist | Current, hover/focus, disclosure open/closed, fetch failure | Logical inline-start; compact becomes drawer; ordinary links are not ARIA application menus; Escape closes disclosure | storefront.navigation, bounded hierarchy/paths |
| Mobile Navigation | Persistent primary destinations; named nav with anchors/buttons | Current, focus, feature unavailable, keyboard-open | Text plus icon; safe-area inset; no overlap with focus/content; unavailable destinations omitted | Shell feature gates; R01 §6; no fake Cart count |
| Search Entry | Discoverable query entry; labelled search form once service exists | Idle, query draft, submitting, no-results/service-error in result region | Compact header prominent; bottom Search focuses entry; no focus theft on page load; Enter submits | Public Search absent; see shell staged behavior |
| Breadcrumb | Ancestors/current context; labelled nav and ol with real anchors | Default, current | Wrap without hiding parents, decorative directional separator aria-hidden, aria-current on current page when included | ProductPage/CategoryPage breadcrumb and SEO paths |
| Footer | Governed support/policy/identity links; footer landmark with named groups | Populated, partial/absent optional links | Stacked compact, columns wide; links remain server HTML; no fake license logos | Verified owned content and NavigationView.links; no invented URLs |

## Controls

| Component | Responsibility / semantic HTML | Required states | RTL / responsive / accessibility | Domain/API authority |
| --- | --- | --- | --- | --- |
| Button | Command; native button, type explicit | Default, hover, focus, active, disabled, busy; toggle pressed only if intentional | Text wraps; keep accessible label while busy, preserve footprint; never a link for mutation | Existing owner command; form owns success/error |
| IconButton | Compact named command; button with decorative icon | Button states; pressed for actual toggle | Visible tooltip optional, accessible name mandatory; 44 × 44; mirror directional meaning only | Calling command, never hidden business logic |
| Input | Labelled short value; native input appropriate type/inputmode/autocomplete | Empty, filled, focus, read-only, disabled, invalid, busy context | Visible unit/help; described-by error, aria-invalid; LTR for byte-sensitive identifiers | Exact owner request grammar; no silent digit normalization |
| SearchInput | Query/clear/submit controls; input type=search plus label | Empty, filled, focus, busy, service unavailable | Full compact width; clear button named, retains focus; optional suggestions need reviewed combobox behavior and API | Search query normalization stays server-owned; no catalog download |
| Select | One finite choice; labelled native select | Empty placeholder if meaningful, chosen, disabled, invalid | Native keyboard; full width compact; long options verified | Only supported enums/sorts/reference values |
| Checkbox | Independent boolean/multiple facet choice; native checkbox + label | Unchecked, checked, indeterminate if relevant, disabled, invalid | Label is target; fieldset/legend groups; no immediate hidden writes | Supported boolean/filter schema |
| Radio | Mutually exclusive choice; native radios/fieldset/legend | Unchecked, checked, disabled, invalid | Native group arrow keys and tab stop; vertical compact where needed | Owner's allowed values |
| Switch | Explicit on/off preference; native checkbox styled as switch, role=switch if appropriate | Off, on, disabled, busy, error | Stable label states action meaning; Space toggles; explain save model; no auto-submit surprise | Only future approved preference/command; no current feature implied |

Input and Select errors retain drafts. A server version conflict requires reconciliation; changing styling must not turn If-Match rejection into overwrite. Read-only permits text selection; disabled is not a substitute for unauthorized disclosure.

## Commerce

**Phase 06D.0 closure (2026-09-17):** the [business contract](../product/product-discovery-contract.md) narrows the future candidates below. In 06D use one card, optional Brand, central exact Toman presentation of authoritative IRR, neutral comparison text only when valid and greater, independent Inventory status and a PDP anchor. OriginalPrice with strikethrough, DiscountBadge, structured ProductMeta beyond Brand, QuantitySelector and merchandising/relationship features remain deferred. Toman is the approved display unit. The missing Storefront-safe utility is a bounded mandatory 06D implementation prerequisite (P1), with boundary tests before price acceptance; no public IRR workaround or preselected workspace. Candidate rows below do not independently authorize implementation; see the [revised 06D plan](../implementation/design-implementation-plan.md#06d---product-discovery--productcard).

| Component | Responsibility / semantic HTML | Required states | RTL / responsive / accessibility | Domain/API authority |
| --- | --- | --- | --- | --- |
| ProductCard | Scannable Product identity and commercial summary; li/article/heading/link | Image present/missing/failure; priced/unpriced; available/unavailable/unknown; optional Brand/comparison | Same information order at every width; full [detailed spec](product-card-spec.md) | ProductCard DTO, R01 DES-03; no card fetch |
| ProductImage | Render safe derivative; picture/img with intrinsic width/height | Loading, ready, decode failure, no image | Contain packaging in reserved square; contextual alt; prioritize only actual LCP image, lazy later images | MediaView ready derivatives only, R01 PDP-05 |
| Price | Exact labelled amount; text/strong, not image | Present, missing, base-only/unresolved payable | Number plus unit stay understandable; wrap large values safely without truncating; consistent money formatter | OfferView.selling/priceBasis; Money owner; base is not final payable |
| OriginalPrice | Truthful comparison amount; text with comparison label, s when valid previous comparison meaning applies | Absent, equal (omit), valid comparison, invalid (suppress/report contract issue) | Secondary text, readable contrast; strike-through alone insufficient | OfferView.comparison and approved claim meaning; never infer historical sale |
| DiscountBadge | One concise approved discount indication; noninteractive span | Absent, approved current indicator | Amber semantic pair + text; no red urgency; no overlap on packaging | Requires authoritative approved discount fact/label; no percent field now, so percentage suppressed |
| Availability | Explicit inventory state; text/status label, no live-region per card | Available, unavailable, unknown; independent purchase-disabled explanation | Do not dim whole card; neutral unavailable, warning for uncertain data; no color-only meaning | OfferView.availability, not publication/title/price |
| ProductMeta | Brand and supplied form/count/identity; text or dl | Partial, absent optional metadata | Wrap label/value; bdi Latin; hide empty pairs | Current optional Brand; structured form/count attributes gated; no title parsing |
| QuantitySelector | Future bounded quantity entry; labelled input + minus/plus buttons | Min/max, invalid, disabled, busy, server-rejected | 44px targets, editable keyboard value, announce result; never swipe-only | Deferred Cart/Checkout limits; not current Inventory adjustment; no default max invented |

## Discovery

| Component | Responsibility / semantic HTML | Required states | RTL / responsive / accessibility | Domain/API authority |
| --- | --- | --- | --- | --- |
| SortControl | Select supported ordering; labelled select/form | Selected, applying, invalid/unsupported, failure | Compact full width/toolbar wrap; preserve query, reset page through approved query contract | Public sort absent; no client ordering of a page subset |
| FilterGroup | Supported facet options; fieldset/legend with native controls | Expanded, selected, zero-count if supplied, disabled, busy, error | Wide sidebar/compact drawer; counts from API; keyboard labels include option/count | Structured facets only; R01 §10, WEB-02 |
| FilterChip | Visible applied predicate and remove command; list item with labelled button | Default, focus, removing, failure | Wrap; remove target at least 44px; accessible name includes facet/value; return focus to next chip/group | Applied URL/query state; no independent shadow filter truth |
| FilterDrawer | Draft filtering in modal dialog, heading/body/action footer | Closed, open, dirty, applying, failure, empty facets | Full-screen below wide; initial focus heading, trap, Escape/cancel discards draft, apply commits, return focus; separate scroll body | Same backend filter schema as desktop; no unsupported controls |
| Pagination | Bounded current pages; named nav with real links | First/middle/last, current, pending navigation, empty | Previous/next always named, wrap; mark current page if page numbers rendered; no fake disabled links | API pageInfo + SEO query policy; signed staff cursors remain a separate variant |

## Information and feedback

| Component | Responsibility / semantic HTML | Required states | RTL / responsive / accessibility | Domain/API authority |
| --- | --- | --- | --- | --- |
| Badge | Small factual status; span | Neutral/trust/success/warning/danger by meaning | Text plus optional decorative icon; no interactive appearance if static | Owner status; never implies certification from eligibility |
| Tabs | Optional mutually exclusive in-page panels; tablist/tab/tabpanel | Selected, focus, disabled, manual activation | Roving focus; Home/End and arrows follow visual RTL order; Enter/Space activates; overflow wraps or deliberate scroll with keyboard | Content supplied server-side; default PDP uses sections/disclosures instead |
| Accordion | Bounded disclosure; details/summary preferred | Open, closed, focus | Enter/Space native behavior; important content in SSR HTML; no blanket desktop-tab/mobile-accordion swap | Supplied content/history; title meaningful, no hidden medical warning |
| Alert | Persistent context/correction; section/p; role=alert for new urgent failure only | Info, warning, error, success, dismissible if noncritical | Inline safe instructions; never solely transient toast; field links/heading when useful | Safe Problem Details/readiness; raw internals never displayed |
| TrustBlock | Explain verified pharmacy/service identity or governance; section/heading/dl/links | Verified complete, partial, expired/unverified (no trust claim) | Facts before decorative mark; stack compact; relevant policy link must resolve | R01 §7/10; content/operations verified data, not saleEligibilityStatus |
| Skeleton | Temporary structural placeholder; aria-hidden shapes | Pending, resolved, failed | Fixed reserved dimensions, no repeated live text; disable shimmer/reduced motion; never replace ready SSR facts | Actual bounded pending request only |
| EmptyState | Explain valid no-data outcome; heading/text/recovery links | Empty catalog, no results, no history | Query/context specific; no irrelevant upsell; preserve navigation | Successful empty API result, never 403/503 |
| ErrorState | Safe failure/retry; heading/message/action; newly inserted error announcement | Recoverable, unavailable, denied, rate-limited | Focus error summary for failed submission, preserve draft; real public HTTP status | Problem/status/Retry-After; retry semantics owned by operation |
| Loading | Named region progress; role=status, aria-busy on changing region | Initial/partial/submission | Keep layout/context; one polite announcement, not per skeleton; spinner decorative | Actual request state; never timed fake success |
| Toast | Supplementary noncritical outcome; status live region | Shown, dismissed, queued | Does not move focus or hide sticky actions; provide dismiss and enough reading time; critical errors stay inline | Confirmed result only; no fabricated optimistic save |

## Composition acceptance

Review semantic DOM with JavaScript unavailable where SSR content is required, keyboard-only operation, mixed Persian/Latin strings, full labels at 200% text/320px reflow and all applicable [states](component-state-matrix.md). Verify no business calculation or alternate data owner is introduced. Existing extra candidates (Textarea, tooltip, modal, popover, SKU selector, denial/404) remain in the inventory; their implementation is only required by an authorized flow.
