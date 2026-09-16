# Phase 06B UI foundation

Date: 2026-09-15. Authority: [preserved Phase 06B brief](phase-06b-request.original.txt). Baseline: clean `dec7fb25a369bf0464c07dac1e5aedc1d3129cc1` on `phase/06b-design-system`. Implementation uses the [canonical specification](../design/canonical-design-principles.md) and [token revision 1.0](../design/canonical-design-tokens.md). These are implementation defaults for human review, not recovered pixel approval. See [executed validation](../testing/phase-06b-validation.md).

## Existing State

Observed before editing: `apps/storefront/public/functional.css` supplied the entire temporary presentation: system font, physical 70rem container, hardcoded colors/spacing, link-only focus, auto-fit desktop products and a 600px two-column mobile exception. `app/layout.tsx` already supplied `lang=fa`, `dir=rtl`, a text identity link and that CSS import. `src/CommerceDocument.tsx` server-rendered PLP/PDP from public DTOs. There were no Storefront `use client` directives, CSS/UI framework, Storybook, approved font binaries or current shared UI consumers.

The test architecture is TypeScript compilation plus Node's native test runner, React static rendering and root-owned Playwright 1.63.0. Production TypeScript initially included `src/**/*.ts` but omitted unreferenced `src/**/*.tsx`; that include is now explicit so future unused-but-exported primitives are checked. The test config includes its new test-only TSX fixture.

## Behavior That Must Be Preserved

- Existing Product/Category DTOs, information order, real navigation/pagination, zero-stock discoverability, exact labelled base IRR and current availability.
- Server-rendered critical content, request-local body/metadata/JSON-LD parity, canonical paths/aliases and true 404/503 behavior. Route, configuration, renderer gateway and commerce document source are unchanged.
- API/Inventory/Pricing authority, separate Admin realm and current dependency pins. No UI money conversion/rounding, discount calculation, catalog fetching, sorting or client-owned commerce facts.

## Temporary Presentation to Replace Later

The existing `.products` article/grid/type rules, Product media width/sizes, breadcrumbs and text header are intentionally temporary Phase 05 presentation. This was appropriate to its authorized functional slice. The existing 600px product/media boundary is retained as a documented legacy exception, paired with `CommerceDocument.tsx`'s image `sizes`; new foundation components use only 48/64/80rem. Final shell, ProductCard, PLP and PDP belong to 06C/D/E/F.

06B changes global canvas/text/link colors, type/focus, logical container width/gutters and common spacing. Existing product columns stay two on compact screens; `minmax(0, 1fr)` and child `min-inline-size:0` allow long text to wrap safely. No PLP/PDP JSX, hierarchy, data behavior, price formatter, route or metadata was rewritten.

## Phase 06B Implementation Strategy

First-party plain CSS, native HTML and small typed React wrappers. Foundation CSS loads once from the root layout before the remaining temporary stylesheet. No runtime styling, fetches, hooks, icon library, new route or demo page. The test fixture is compiled under ignored `.test-build` and loaded by the test runner only.

### Files and token mapping

| Location | Responsibility |
| --- | --- |
| [tokens.css](../../apps/storefront/src/ui/tokens.css) | Semantic palette/aliases, typography, spacing, radii/borders/elevation, focus/targets, motion/layers, container and responsive values |
| [foundations.css](../../apps/storefront/src/ui/foundations.css) | Small base reset, semantic type roles, focus/forced colors, CSS layout/surface/accessibility/bidi patterns |
| [primitives.css](../../apps/storefront/src/ui/primitives.css) | Native button/field/choice/feedback states using semantic tokens |
| [Button.tsx](../../apps/storefront/src/ui/Button.tsx) | Button and named IconButton |
| [Fields.tsx](../../apps/storefront/src/ui/Fields.tsx) | Input, Select, Checkbox, Radio and semantic Fieldset |
| [Feedback.tsx](../../apps/storefront/src/ui/Feedback.tsx) | Alert, LoadingIndicator, Skeleton, EmptyState and ErrorState |

Canonical dotted identifiers map directly to kebab custom properties: `color.text-primary` becomes `--color-text-primary`, `space.4` becomes `--space-4`. Line-height/weight are separate properties. There is no second palette or altered exact recommendation. Page/hero sizes and gutter/gap/column tokens change only in `tokens.css` at 48/64/80rem. Native CSS cannot interpolate custom properties into media conditions; do not scatter copied numeric conditions in consumers. Future page-specific composition may require scoped rules at these same documented bands.

### Typography and assets

Recovered requirement: self-hosted **Vazirmatn**, Persian-first and system fallback. No licensed/versioned/hashed binary or approved download source is present. No font was downloaded, packaged, preloaded or claimed self-hosted. `Vazirmatn, system-ui, sans-serif` safely falls back; code uses `ui-monospace, SFMono-Regular, Consolas, monospace`. `font-synthesis:none` avoids invented weights. Sizes use rem without forcing the root size, line heights are unitless, and no Persian tracking is applied.

Semantic CSS roles include body/body-strong, label, caption/metadata, card-title, subheading, section, page, hero and price/original-price typography. The price styles only describe text. Existing public `Intl.NumberFormat('fa-IR').format(BigInt(minor))` remains in its current renderer with the explicit ریال label. The private backend money implementation cannot be imported into Storefront. Toman display awaits a reviewed shared formatter; there is no conversion or relabelling in this phase.

Before activating a font: record approved source, license, version, hash and real 400/500/700 weights; self-host verified WOFF2 with swap and verify Persian/Latin/ZWNJ/digits, loaded/blocked reflow and font-related layout shift. Exact font fidelity is not currently claimed.

### Layout API

Use CSS classes on the semantic element the caller actually needs:

```tsx
<section className="ui-container ui-section">
  <div className="ui-stack">
    <h2>...</h2>
    <ul className="ui-grid">...</ul>
  </div>
</section>
```

`ui-container`: centered, border-box, 80rem maximum including 1/1.5/2rem gutters. `ui-section`: responsive block separation. `ui-stack`: vertical gap and child block-margin reset. `ui-cluster`: wrapping inline groups without reordered children. `ui-grid`: canonical column ceiling with a 9rem floor; reduces count when content width cannot fit. `ui-prose`: 65ch measure. `ui-surface`: plain semantic surface, no generic Card abstraction or automatic elevation. A nested/wide section uses the same container boundary; no full-bleed business surface is enabled. Truly two-dimensional tables will need a labelled overflow region in their own scoped phase, not a globally wider page.

### Component API and ownership

| Primitive | API / reason for inclusion | Server/client classification |
| --- | --- | --- |
| Button | Native button props; primary/secondary/quiet/danger; default type=button, explicit submit supported; loading keeps label/size and disables duplicates; caller owns request state/status | Server-compatible, no directive/hooks |
| IconButton | Button plus required nonempty `label`; wraps decorative icon with aria-hidden; at least 44px both axes; upcoming shell close/menu commands | Server-compatible |
| Input | Stable unique `id`, visible `label`, optional help/error, native required/disabled/readOnly/inputMode/autocomplete; error adds invalid and merges described-by; draft unchanged | Server-compatible |
| Select | Native finite choice, same label/error API; no invented options/sort policies; foundation for specified later forms/discovery | Server-compatible |
| Checkbox/Radio | Native checked/value/name/disabled behavior; label is full 44px target; Radio requires name/value; no facet or selection model | Server-compatible |
| Fieldset | Native fieldset/legend; named related choices and native disabled grouping | Server-compatible |
| Alert | Info/warning/danger/success text surfaces; `announcement=off` for SSR/persistent messages, polite/status or assertive/alert only for actual new outcomes | Server-compatible |
| LoadingIndicator | Required caller label, one polite status; caller marks the changing region aria-busy | Server-compatible |
| Skeleton | Required inline/block dimensions, decorative/aria-hidden, static, bounded to available width | Server-compatible |
| EmptyState/ErrorState | Supplied heading/body/action; h2 or h3 hierarchy; no fabricated text or retry semantics; error announcement opt-in | Server-compatible |

No new client components. A later interactive owner may import a primitive into its own client boundary to supply callbacks/state; the primitive itself does not expand the server tree. Button loading's dashed boundary/cursor marks pending without animation or label replacement. Mutations still require server idempotency; native disabled only prevents repeated local activation while loading is supplied.

SearchInput, Switch, overlays, Badge/commerce status and every final shell/page composition are deferred. The current shell contract requires a noninteractive unavailable notice until public Search is authorized; an enabled no-op Search control is not needed. Choice controls are generic groundwork for canonical native forms, not PLP facets. No generic meta-framework, giant Card API or speculative Admin theming.

### RTL and accessibility

The existing `html lang=fa dir=rtl` stays authoritative. Logical margins/padding/sizes/borders and normal DOM order preserve reading and focus order. Use `<bdi dir="ltr" className="ui-code">` for byte-sensitive codes; `ui-number` provides tabular numeric presentation only. Never reverse strings, normalize input digits, convert money or apply Search normalization in these primitives.

Only a horizontal LTR-designed previous/next/back/forward/breadcrumb arrow opts into `ui-icon-directional`; RTL then mirrors it. Search/account/cart/close/menu, logos and Product media never receive that class. IconButton does not automatically mirror its child.

All focusable elements receive 3px semantic focus plus 2px surface separator; forced-colors keeps a real outline. Native controls retain keyboard operation. Busy/disabled controls are native disabled; errors remain associated while focused; help/error text is full body size. Choice labels supply the minimum 44px target, with 8px gaps in clusters. Skeleton is static and transitions reduce to zero. `ui-visually-hidden` is for supplemental noninteractive text only, not a hidden focusable control or skip link. Consumers must not clip focus with overflow or cover it with later sticky surfaces.

## Package Location Decision

Everything remains **Storefront-local** in `apps/storefront/src/ui`. No approved shared UI consumer exists; Admin final visual direction is a separate gate. A `packages/ui` package would add an unsupported boundary for hypothetical reuse. The root-owned browser harness resides under `scripts/foundation` because Playwright is a root devDependency and environment/process access is permitted in tooling, not application modules. Boundary verification initially caught its app-test placement; it was moved without adding a dependency or weakening the checker.

## Dependencies and performance

**No new dependencies.** Node 24.21.0, pnpm 12.3.4, TypeScript 6.0.3 and all framework/browser-tool pins remain frozen. No installation, lockfile mutation, runtime CSS-in-JS, browser font fetch or new hydration boundary. CSS custom properties are browser-native. Static skeleton dimensions avoid geometry changes in the primitive; matching final content is the caller's responsibility. Bundle/CWV benchmarks were not run; no LCP/CLS/INP improvement or regression budget is claimed proven by component tests.

## Limitations and Phase 06C dependencies

- Verified font binaries, cross-browser/real-device and human screen-reader review remain outstanding. Browser accessibility-tree/keyboard checks are evidence, not a full WCAG audit.
- Captures are implemented review candidates, not approved visual-regression baselines or recovered mockups. No final PNG/Figma exists.
- Legacy Phase 05 product/media breakpoint, media presentation and commerce typography await 06D/E/F; gateway-generated outage fallback remains unchanged.
- 06C may use foundations for the supported shell only under new authorization. It must implement/test skip-link and landmark composition, accessible drawer focus/scroll/resize cleanup, sticky/safe-area/keyboard behavior and real server navigation.
- Public Search, customer identity, Cart and governed policy/logo content retain their own availability/approval gates. No dead destinations or staff links in customer navigation. This phase does not start 06C.
