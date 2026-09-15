# Accessibility pre-implementation review

## Canonical implementation requirements — Phase 06A.2

**Recovered Requirement:** R01 §6/14 and DES-02/04/QA-03 target WCAG 2.2 AA and at least 44 × 44 touch targets. **Current Recommendation:** concrete component constraints below operationalize that target. These are acceptance requirements, not a claim of implemented compliance. Primary standard: [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/), checked 2026-09-15; no new runtime test executed.

| Topic | Binding design/implementation constraint | Later verification |
| --- | --- | --- |
| Focus | Every keyboard target has visible focus; use shared focus tokens; sticky bars/overlays cannot obscure it | Tab/Shift+Tab through all controls, including error and disabled-adjacent controls; forced-colors check |
| Semantics | One main landmark and meaningful H1; headings follow structure; links navigate, buttons act; collections/lists and tables use native relationships | Inspect server HTML and accessibility tree; no clickable div substitutes |
| Keyboard | Every action operates without pointer; no unintended traps; disclosures retain native Enter/Space behavior | Main nav, chips, sort, gallery, forms and pagination walkthrough |
| Dialogs/drawers | Named modal, appropriate initial focus, contained Tab, Escape/close, inert background, restored visible trigger; resize cleans up hidden overlays | Open/close by keyboard; test dirty filter cancel/apply and background scroll |
| Labels | Visible associated label; accessible name includes visible words; units/requiredness/help explicit; placeholder is supplementary | Input/select/checkbox/radio/switch/clear/remove/close names announced correctly |
| Errors | Preserve draft; safely identify correction; associate field errors with aria-invalid/described-by; failed submit focuses linked summary | Native and API validation; no raw internals; error is not communicated by red alone |
| Touch | Product rule: target at least 44 × 44 CSS px, adequately separated; recommend 8px gap without overlapping hit areas | Measure close/chip/thumbnail/nav controls. WCAG AA target-size minimum is 24 × 24 with exceptions; project 44px rule is stronger, not an assertion that AA universally requires 44px |
| Contrast | Normal text at least 4.5:1; qualifying large text at least 3:1; necessary controls/icons/state boundaries at least 3:1 | Evaluate actual semantic token pairs and images/backgrounds; decorative border alone cannot identify a control |
| Reflow / text | At 320 CSS px equivalent and 200% text resizing, no loss of content/actions; support user text-spacing overrides | 400% desktop zoom, long Persian title/price/Latin SKU; permit horizontal scroll only for true two-dimensional content |
| Color / state | Selected, available, warning, error and success use text/shape/semantics as well as color | Grayscale inspection and screen-reader state check |
| Motion | No autoplay campaign; respect prefers-reduced-motion; no essential content depends on animation/swipe/drag alone | Reduced-motion and keyboard alternatives; suppress skeleton shimmer |
| RTL order | fa/rtl at document/overlay roots; DOM order matches visual/read order; isolate Latin values without reversing characters | Read heading→gallery→offer and breadcrumb/filter groups with screen reader; mixed punctuation/ZWNJ |
| Images | Contextual Media alt; decorative/redundant linked image empty alt where link title names destination; packaging not silently cropped | Missing/failed image and gallery names; dimensions reserve layout |
| Status / screen readers | One polite result/save/loading announcement; aria-busy on relevant region; assertive alerts reserved for newly occurring urgent errors | No repeated per-card or SSR-on-load announcement; outcomes remain visible after toast dismissal |
| Authentication | Support password managers and paste/autofill; don't impose cognitive puzzles or block assistive entry | Preserve existing staff password/TOTP security and input grammar; no customer identity implementation implied |
| Financial/data error prevention | Future legally/financially consequential submission supports review/correction/confirmation or reversibility as applicable | Relevant transaction phase only; current destructive Admin confirmations must name action/resource and preserve reasons |

Target 44px applies to standalone controls; ordinary inline prose links may use their natural line boxes where the standard permits, while navigation/action links must satisfy the product target. The focus ring dimensions and gaps are new recommendations, not recovered exact values or a claim of AAA conformance.

06B acceptance combines rendered contrast/target/reflow checks, automated accessibility scans and manual keyboard/screen-reader review of implemented components. 06C–G extend to complete pages/processes. Passing static documentation or screenshots alone cannot establish WCAG conformance. Admin final styling remains unapproved, but its existing semantics/security must survive future changes.

## Historical pre-implementation analysis

The original findings below describe the pre-recovery evidence gap; the numeric/state requirements above now resolve those design-input unknowns. Runtime compliance remains unverified in this documentation phase.

No approved design assets are available. No WCAG compliance, contrast ratio, target-size pass or assistive-technology pass is claimed. Classification concerns requirements and review gaps. [Existing project requirements](../requirements/non-functional-requirements.md) and [rendering architecture](../architecture/storefront-seo-architecture.md) provide the basis; screenshots cannot prove behavior.

| Topic | Classification | Requirement / evidence limit |
| --- | --- | --- |
| Document hierarchy and semantics | Confirmed Requirement | Preserve header/nav/main, semantic lists/articles and one meaningful page H1; current PLP/PDP have semantic source, target hierarchy Unknown |
| Heading hierarchy | Confirmed Requirement | Levels follow document structure, not visual font size; preserve Product body headings and distinguish Admin page/section headings |
| Labels / input instructions | Confirmed Requirement | Programmatic labels, explicit units/requiredness/format; current Field/ActionForm and TOTP labels are functional evidence |
| Validation and API errors | Confirmed Requirement | Associate field errors where available, announce outcome and explain correction; current generic ValidationError summary is not full field-error UX |
| Keyboard navigation / focus-visible | Confirmed Requirement | Native controls first, meaningful tab order and visible focus; no approved focus visual supplied |
| Dialog/drawer focus | Confirmed Requirement if introduced | Name dialog, manage entry/return focus and keyboard close; modal background must not remain interactable; no overlay design supplied |
| Touch targets | Unknown | Final target geometry absent; measure actual rendered targets and spacing against project accessibility acceptance criteria during implementation |
| Contrast | Unknown | No final palette/font/size evidence; measure text/control/focus combinations after rendering |
| Color alone | Potential Risk | Stock, readiness, error/success and selected states need text/icon/semantic cues; risk to check on intake, not an observed final-design violation |
| Image alt | Confirmed Requirement | Use contextual Media usage alt; decorative images empty alt; linked image accessible name must express destination without needless repetition |
| Motion / reduced motion | Unknown | No motion evidence or animation requirement; if introduced provide reduced-motion behavior and avoid motion-dependent information |
| Zoom / responsive readability | Confirmed Requirement | Reflow without lost actions/content; long Persian text and Latin identifiers, large fonts and mobile landscape need inspection |
| Loading / partial failure | Confirmed Requirement | Announce busy/status; preserve context/focus and usable recovery; disable only relevant actions |
| Staff authentication / denial | Potential Risk | Restyling must preserve password manager/TOTP semantics and safe errors; no weaker identity flow or role disclosure |

Future verification: targeted keyboard and screen-reader walkthroughs of chosen controls, label/error associations, focus restoration, zoom/reflow, contrast measurement and touch checks on representative desktop/mobile layouts. Automated accessibility checks supplement manual review; static screenshots and visual diff alone cannot certify conformance. No runtime accessibility test was executed in Phase 06A.
