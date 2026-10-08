# Canonical design tokens

Version 1.0 · Phase 06A.2. [Principles](canonical-design-principles.md) and [source authority](source-of-truth.md) govern these tokens. All exact values below are **Recommendation**, except the explicitly recovered font identity and 44 × 44 minimum. They are implementation defaults for review, not historical pixel measurements. No runtime token file is created.

## Current typography override — 2026-10-08

The explicit current design decision supersedes the old runtime family selection without erasing its historical provenance:

- Active runtime and visual target: self-hosted `IRANSansXV`, variable `wght` axis 100–900. The supplied font also exposes a custom `dots` axis (0–8); Daromarket keeps its default value unless a future design decision explicitly uses it.
- Fallback runtime: self-hosted `Vazirmatn Variable`, pinned through `@fontsource-variable/vazirmatn`; system families are fallback only.
- Body, display and commerce numerals share the same Persian-first family chain.
- Persian prices/counts use normal tracking; no negative letter-spacing is applied.
- IRANSansXV is served from Daromarket public assets; no third-party hotlinking is part of the runtime.

## Recovered requirements

| Token / rule | Recovered value or direction | Classification / locator |
| --- | --- | --- |
| font.persian | Vazirmatn, self-hosted, system fallback | Recovered Exact Value (family/loading direction only), R01 §6 |
| target.minimum | 44 × 44 pixels minimum, adequately separated | Recovered Exact Value, R01 §6; CSS-pixel interpretation is Recommendation |
| color.direction | Navy or dark green for trust; neutral surfaces; amber discounts; red error/warning | Recovered Requirement, R01 §6; no exact colors |
| elevation / rhythm | Scannable grids, stable image boxes, limited skeletons | Recovered Requirement, R01 §6; no exact geometry |

## Typography — Recommendation

Use rem for font sizes; values in parentheses assume the user's default 16px root, never force that root size. Unitless line heights allow zoom. No Persian letter-spacing or synthetic condensed glyphs.

| Token | Recommended value | Usage |
| --- | --- | --- |
| font.body | IRANSansXV, Vazirmatn Variable, Tahoma, Arial, system-ui, sans-serif | Self-hosted Persian-first runtime with the approved IRANSansXV primary face |
| font.latin | IRANSansXV, Vazirmatn Variable, Tahoma, Arial, system-ui, sans-serif | Same family chain for mixed Brand/UI text; no decorative face |
| font.code | ui-monospace, SFMono-Regular, Consolas, monospace | SKU/technical identifiers only; preserve case/leading zeros and use bdi dir=ltr |
| weight.regular / medium / strong | 400 / 500 / 700 | Prose / controls and labels / headings and selling price; obtain real weights, no faux bold |
| type.caption | 0.875rem (14px), line-height 1.75, weight 400 | Secondary metadata/unit labels, never safety-critical instructions |
| type.body | 1rem (16px), line-height 1.8, weight 400 | Product and governed content |
| type.label | 1rem (16px), line-height 1.5, weight 500 | Controls; min-height rather than clipping fixed text height |
| type.card-title | 1rem (16px), line-height 1.75, weight 500 | Full Product name; wrap rather than truncate essential identity |
| type.subheading | 1.125rem (18px), line-height 1.65, weight 700 | Card groups and secondary sections |
| type.section | 1.5rem (24px), line-height 1.5, weight 700 | H2 sections |
| type.page | 1.75rem (28px) below wide; 2rem (32px) at wide, line-height 1.5, weight 700 | H1; long Persian titles wrap naturally |
| type.hero | 2rem (32px) below wide; 2.5rem (40px) at wide, line-height 1.4, weight 700 | Approved Homepage value proposition only |
| type.price-card / price-pdp | 1.125rem / 1.5rem, line-height 1.5, weight 700 | Selling/base price; label as base while payable unresolved |
| type.original-price | 0.875rem, line-height 1.75, weight 400 | Text-secondary plus semantic comparison label; never size/color alone |

Use Persian digits for localized display counts and money; isolate complete numeric values and units appropriately. Use tabular numerals for price/history alignment where the actual face supports them. Keep input/API identifier grammar unchanged. [Money](../contracts/money.md) governs exact authoritative IRR and centralized lossless Toman presentation: no Number conversion, component-local division/rounding or truncation. The [06D.0 human correction](../implementation/phase-06d0-correction.original.txt) confirms Storefront-facing Toman and Admin-facing Toman where applicable. The current runtime's labelled IRR is historical behavior, not the ProductCard target. Phase 06D must implement and test the missing type-safe reusable presentation utility before price acceptance; absent utility is a prerequisite gap, never a public IRR workaround or permission to relabel an unconverted amount. No formatter/runtime change is made in this documentation correction.

Font assets/license/version/hash are not supplied. During 06B obtain and record the licensed source, verify Persian/Latin/ZWNJ/digits and all selected weights; use system-ui fallback until verified. Preload only the actually used critical font resource; measure layout stability with fonts both loaded and blocked. No new font/network dependency is added now.

## Semantic palette — Recommendation

One dark teal/green family is selected from the recovered alternatives. Token roles, values, aliases and valid pairs below form the palette; pages must not invent local state colors. Use solid colors for text/control states, not opacity that changes contrast unpredictably.

| Token | Recommended hex / alias | Intended use |
| --- | --- | --- |
| color.canvas | #F8FAFC | Page canvas |
| color.surface | #FFFFFF | Card/control surface |
| color.surface-elevated | color.surface | Drawer/dialog; elevation is structural |
| color.surface-subtle | #F1F5F9 | Hover/selected-neutral backgrounds and skeleton blocks |
| color.text-primary | #0F172A | Main text |
| color.text-secondary | #334155 | Supporting copy and comparison price |
| color.text-muted | #475569 | Metadata that still needs readable contrast |
| color.border | #CBD5E1 | Decorative separation only |
| color.control-border | #64748B | Necessary control boundary; stronger than decorative border |
| color.brand | #115E59 | Primary action and links |
| color.brand-hover | #134E4A | Primary hover |
| color.brand-active | #042F2E | Pointer activation / active action |
| color.on-brand | #FFFFFF | Text/icons on all brand action fills |
| color.trust | color.brand | Verified identity/service information, no extra brand color |
| color.trust-surface | #F0FDFA | Trust/selected background |
| color.discount | #92400E | Discount text/icon |
| color.discount-surface | #FFFBEB | Discount background |
| color.success | #166534 | Confirmed successful outcome |
| color.success-surface | #F0FDF4 | Success notice background |
| color.warning | color.discount | Nonfatal caution; label distinguishes caution from discount |
| color.warning-surface | color.discount-surface | Advisory notice background |
| color.danger | #991B1B | Errors and severe warnings / destructive action text |
| color.danger-surface | #FEF2F2 | Error background; never ordinary stock depletion |
| color.focus | color.brand | Focus outer ring on light surfaces |
| color.focus-separator | color.surface | Inner ring/gap around dark/colored elements |
| color.disabled-text | color.text-muted | Explain disabled controls without unreadable fading |
| color.disabled-surface | color.surface-subtle | Disabled fill |

Allowed text pairs: primary/secondary/muted on canvas/surface/subtle; on-brand on brand/hover/active; brand on trust-surface; discount/warning on discount-surface; success on success-surface; danger on danger-surface. Body text must reach 4.5:1; necessary control boundaries/icons/focus 3:1 against adjacent colors. Decorative border is not a control affordance. Offline sRGB contrast arithmetic checked 17 text pairs (minimum 6.81:1) and 6 control-border/focus pairs on canvas/surface/subtle (minimum 4.34:1). Validate actual rendered combinations in 06B; source-only palette arithmetic does not certify accessibility. See [accessibility](accessibility-review.md).

## Space, shape and state geometry — Recommendation

| Family | Tokens / recommended values | Use |
| --- | --- | --- |
| spacing | space.0=0; .1=0.25rem; .2=0.5rem; .3=0.75rem; .4=1rem; .6=1.5rem; .8=2rem; .12=3rem; .16=4rem | Small reusable scale; logical gaps/padding |
| radius | radius.none=0; small=0.375rem; control=0.5rem; card=0.75rem; overlay=1rem; pill=999px | Pill only for compact badges/chips; full-screen drawer radius=none |
| border | border.width=1px; selected.width=2px | Reserve border space or use inset treatment to avoid shift |
| focus | outer=3px color.focus; separation=2px color.focus-separator | Visible on light/dark controls; forced-colors outline fallback; never clipped |
| shadow | none=none; raised=0 1px 3px #0F172A14; overlay=0 12px 32px #0F172A29 | Cards normally border/no shadow; overlays only elevated |
| control | min-block-size=2.75rem and never below 44 CSS px; inline padding=space.4; gap=space.2 | Height expands with wrapping/zoom; icon-only target also at least 44px wide |
| motion | feedback=120ms; overlay=180ms; reduced=0ms | Opacity/color transitions only where useful; no automatic carousel or essential animation |
| layer | content=0; sticky-header=10; mobile-nav=20; backdrop=30; dialog=40; toast=50 | Skip link on focus above shell; toast cannot cover modal actions |

## Layout and breakpoints — Recommendation

| Token / band | Value / component behavior |
| --- | --- |
| layout.container | max-inline-size 80rem including gutters; width 100%; centered with logical auto margins; border-box |
| layout.prose | max-inline-size 65ch, width 100%; never narrow tables by truncating values |
| breakpoint.medium | min-width 48rem; wider gutters and 3-card grid; tablet still uses compact shell |
| breakpoint.wide | min-width 64rem; full desktop header/nav, PLP sidebar and two-region PDP |
| breakpoint.large | min-width 80rem; max container and spacious desktop grid |
| layout.gutter | 1rem compact; 1.5rem medium; 2rem wide and above |
| layout.section-gap | 2rem compact; 3rem medium; 4rem wide |
| layout.grid-gap | 0.75rem compact; 1rem medium; 1.5rem wide |
| layout.card-columns | 2 compact when each card has at least 9rem; otherwise 1; 3 medium; 4 wide without sidebar; 5 large without sidebar |
| layout.plp-sidebar | 15rem at wide and above; gap 1.5rem; main grid 3 wide / 4 large; fall back to fewer columns if minimum card width fails |
| layout.pdp | wide: two equal minmax(0,1fr) regions with 2rem gap; compact/medium: one column |
| layout.image-ratio | 1:1 contain on surface for cards/main Product image; preserve derivative intrinsic dimensions; no packaging crop |
| layout.mobile-nav | minimum block-size 4rem plus safe-area inset; grows with text; reserve actual rendered height in content |
| layout.drawer | full inline/block viewport (dynamic height) below wide; desktop dialog max-inline-size 30rem for a scoped overlay |

The 9rem card floor and fallback are recommendations to protect long Persian names at 320 CSS px/zoom; never force two columns when text overflows. No desktop height is fixed for text-bearing cards. Browser media boundaries are CSS behavior rules, not archival screen dimensions. Full responsive/focus/scroll behavior is in [responsive contract](responsive-contract.md).

## Acceptance and change control

Token IDs are proposed semantic API names, not new runtime package names. Implement within existing approved roots; creating packages/ui or upgrading tooling requires separate architectural authorization. 06B records accepted token revision, verifies font provenance, contrast/state pairs and reflow, then approves an implemented baseline. Any revision updates this registry, affected component states and screenshots together. Final PNG/Figma matching is not claimed.

## Phase 06B implementation record

Revision 1.0 is implemented as the review candidate in [Storefront tokens.css](../../apps/storefront/src/ui/tokens.css), with dotted names mapped directly to kebab-case CSS custom properties. **No exact recommended token value changed.** The earlier statement that no runtime token file exists describes the original documentation phase. Recovered font identity/44px direction and new Recommendations remain distinct.

Additional component pairing: danger Button hover/active uses on-brand text on danger fill; rendered contrast is tested in the [06B validation](../testing/phase-06b-validation.md). This adds a semantically justified destructive-control state, not another palette value or commercial state. Font binaries remain unavailable: safe system fallback is implemented, with no unverified download/self-hosting claim. Browser captures are implementation review candidates; human approval is still required before adopting visual-regression baselines. See [implementation details](../implementation/phase-06b-ui-foundation.md).
