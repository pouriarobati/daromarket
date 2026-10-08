# Canonical Daromarket design specification

Version 1.0 · 2026-09-15 · Phase 06A.2. This is the canonical entry point for implementation agents. It defines Storefront design direction and separate durable Admin UX principles; it does not implement UI or certify a deployed design.

## Superseding typography decision — 2026-10-08

**Previous decision:** recovered requirement R01-TYPE specified self-hosted Vazirmatn for Persian UI.

**Reason for change:** the approved current visual direction now explicitly targets the typography used by Snapp Market, and recent Storefront validation showed Readex Pro produced inconsistent Persian numeral and glyph treatment. Live Snapp Market inspection identifies its UI family as `IRANSansXV`, a variable face covering weights 100–900.

**Current decision:** `IRANSansXV` remains the visual/metric target for Daromarket typography, but the active Storefront/Admin runtime is pinned self-hosted `Vazirmatn Variable` so rendering is deterministic for every user. Do not place `IRANSansXV` in the active font stack unless Daromarket supplies an approved self-hosted webfont and explicit `@font-face`; do not hotlink or copy Snapp Market font binaries.

**Trade-off:** typography structure, weights, numerals and runtime loading are production-ready now; exact Snapp Market glyph parity is intentionally not claimed while Vazirmatn is the active face.

## Authority and classification

Apply in order: current approved Phase 02–05 architecture/ADRs; current domain/API contracts; validated Phase 05 runtime behavior; recovered UX/UI specification; relevant dated current-site evidence; explicit new recommendations. See [source policy](source-of-truth.md), [manifest](design-manifest.md) and [conflict filtering](design-conflicts.md).

**Recovered Requirement** means a requirement present in R01, the recovered [working specification](../../references/design/spec/daromarket-redesign-project-definition.md), retained within current authority. It does not mean implemented or pixel-approved. **Current Recommendation** / **Recommendation** / **Recommended Responsive Rule** means a new Phase 06A.2 design decision proposed for consistent implementation. **Current Contract** identifies an existing approved technical constraint. Confirmed/Observed/Inferred/Unknown describe evidence certainty separately.

Source locators below are the original numbered sections and backlog IDs, not invented screen IDs. Where a recovered requirement conflicts with a current contract, the contract wins and the conflict register records its disposition. Future feature requirements remain conditional on their own data and authorization.

## Principles and traceability

| ID | Classification | Rule | Source / implementation consequence |
| --- | --- | --- | --- |
| R01-RTL | Recovered Requirement | Design Persian/RTL first, including reading order, navigation, forms and mixed text; do not merely flip a desktop LTR layout | R01 §6; [RTL contract](rtl-guidelines.md) |
| R01-TYPE | Recovered Requirement | Use self-hosted Vazirmatn with a system fallback for Persian | R01 §6; exact files, weights and sizes are recommendations in [tokens](canonical-design-tokens.md) |
| R01-A11Y | Recovered Requirement | Target WCAG 2.2 AA: descriptive headings/labels, visible focus, keyboard access, reflow, contrast, accessible authentication and financial error prevention | R01 §6/14, DES-02, QA-03; [accessibility requirements](accessibility-review.md); future transactions only when separately scoped |
| R01-TOUCH | Recovered Requirement | Interactive touch targets at least 44 × 44 pixels with adequate separation | R01 §6; interpret pixels as CSS pixels (Current Recommendation), including icon/close/remove controls |
| R01-COLOR | Recovered Requirement | Restrained navy or dark-green trust family, neutral backgrounds, amber discount emphasis, red for error/warning | R01 §6; dark teal/green branch selected as Current Recommendation; no recovered hex values |
| R01-TRUST | Recovered Requirement | Make pharmacy identity, technical responsibility, authenticity and service policies understandable; identify qualified authors/reviewers and content sources | R01 §7/10; verified, governed facts only; no decorative certificate implying approval |
| R01-GRID | Recovered Requirement | At most one dominant carousel/campaign area; other merchandising uses scannable grids | R01 §6/10; Current Recommendation: one static hero, no autoplay |
| R01-STABLE | Recovered Requirement | Reserve image dimensions and use skeletons sparingly to avoid layout shift | R01 §6, PDP-05; do not replace SSR facts with loading placeholders |
| R01-MOBILE | Recovered Requirement | Mobile navigation prioritizes Home, Search, Cart and Account with persistent discoverable Search | R01 §6, DES-04; destinations only become active when working functionality is authorized |
| R01-DISCOVERY | Recovered Requirement | Separate category, customer need, ingredient, form, audience and Brand concepts; expose meaningful structured discovery | R01 §5/9/10, WEB-02; never derive facets from title strings |
| R01-CARD | Recovered Requirement | Consistent image/title/Brand/price/discount/availability and meaningful action across viewports | R01 DES-03; current action is Product navigation; [ProductCard](product-card-spec.md) |
| R01-PDP | Recovered Requirement | Product identity and current commercial facts precede detailed governed usage/warnings/composition/reviewer information | R01 §10, PDP-01–08; no invented health facts or purchase action |
| R01-SEO | Recovered Requirement | Preserve valuable URLs, meaningful H1, content/schema consistency and crawlable discovery | R01 §9/15, WEB-01/03; current SEO policy resolves facets and publication conflicts |
| N01-CALM | Current Recommendation | Use one dominant action per region; visual hierarchy comes from type, space and alignment before decoration | No additional brand colors, floating promotions, repeated urgency or dense badge stacks |
| N02-PROGRESS | Current Recommendation | Distinguish pending, empty, unavailable, failed and unauthorized; retain context and offer an actionable recovery when supported | [States](component-state-matrix.md); never turn an API failure into a zero-result claim |
| N03-GOVERNANCE | Current Recommendation | Maintain one token/state registry; record deliberate changes and their affected components | [Design decision record](../decisions/design/0001-canonical-recovered-specification.md); future approved visuals supersede presentation through change control |

## Implementation specification map

- Foundations: [tokens](canonical-design-tokens.md), [component specifications](canonical-component-spec.md), [inventory](component-inventory.md), [state matrix](component-state-matrix.md).
- Storefront: [shell](storefront-shell-spec.md), [Homepage](homepage-spec.md), [PLP](plp-spec.md), [ProductCard](product-card-spec.md), [PDP](pdp-spec.md).
- Cross-cutting: [mobile](mobile-experience-spec.md), [responsive contract](responsive-contract.md), [RTL](rtl-guidelines.md), [accessibility](accessibility-review.md), [SEO](seo-design-review.md).
- Boundaries: [API mapping](api-ui-mapping.md), [domain mapping](domain-ui-mapping.md), [current vs target](current-vs-target-ui.md), [Admin UX](admin-ux-principles.md).
- Delivery: [implementation plan](../implementation/design-implementation-plan.md), [visual validation](../testing/visual-regression-strategy.md), [revalidation](../testing/phase-06a-validation.md#phase-06a2-revalidation).

## Readiness and limits

The canonical specification removes dependence on nonexistent mockups for 06B foundations. Exact recommended token values remain explicitly new and require acceptance in the 06B implementation review before screenshot baselines are approved. Missing logo/font binaries do not force invented branding: use existing text identity and the specified system fallback until licensed assets are verified. Admin final visuals, actual merchandising/legal/health copy, advanced Catalog facets, public Search and purchase flows remain separate gates. No runtime work is authorized by this documentation phase.
