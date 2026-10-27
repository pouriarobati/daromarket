# Visual design QA records

## Hero Carousel — 2026-10-24

## Reference and implementation

- Source visual truth: `/workspace/scratch/7fdc19225fa9/upload/image(20261024-145107).png` (623 × 266 px, Snapp Market mobile carousel).
- User-reported Daromarket screenshots: `image(20261024-153237).png` (550 × 164 px) and `image(20261024-153303).png` (1854 × 630 px).
- Before-state implementation screenshot: `D:\Daromarket\cache\hero-before-390.png` (358 × 119 px carousel crop, viewport 390 × 920 CSS px, DPR 1); desktop `D:\Daromarket\cache\hero-before-1440.png` (1376 × 459 px crop, viewport 1440 × 920 CSS px, DPR 1).
- After-state screenshots: `D:\Daromarket\cache\hero-after-390.png` and `D:\Daromarket\cache\hero-after-1440.png`, captured from the feature worktree release on isolated port 3001 at 390 × 920 and 1440 × 920 CSS px (DPR 1). Both opened and visually compared with the reference on 2026-10-24. Docker/PostgreSQL were healthy; the API ready endpoint and main Storefront each returned HTTP 200. Preview uses local API and media origins; the initial CSP mismatch between `127.0.0.1` and `localhost` was corrected before screenshots were accepted.
- State: first Hero slide, two banners present in the last healthy browser session. The reference shows adjacent-slide peeks and compact white pagination dots.

## Findings and changes made (verified in the rendered page)

- **P1 — Intrusive controls:** The implementation added large overlay arrows and a pause button absent from the target. JSX and corresponding CSS selectors were removed. Carousel remains swipeable and has individually labelled pagination dots.
- **P1 — White strips in image frame:** Source image measured around 320:103 while the configured frame was 3:1. `object-fit: contain` introduced letterboxing. Only the multi-image Hero now uses `object-fit: cover`; the Banner List image behavior is preserved. Potential side cropping with strongly mismatched assets must be checked against marketing text.
- **P2 — No preview of adjacent slides:** Slides previously occupied 100% of the scroll viewport. Scoped symmetric horizontal padding, a gap, centered snapping and center-relative scroll deltas now expose part of the next slide.
- **P2 — Oversized dark pagination:** Pagination pills were reduced to small, high-contrast dots with a subtle shadow and no large dark background.

## Required fidelity surface review

- Typography: Existing site fonts and banner asset text remain unchanged; no replacement text overlay was introduced.
- Spacing: Horizontal peek, responsive mobile and desktop crops were captured and reviewed.
- Color: Existing design tokens preserved; pagination uses white with contrast shadow.
- Image: Hero alone uses cover; copy remains legible at both verified viewports. Very different future source ratios may still crop artwork and should be previewed in Admin.
- Copy: No marketing copy changed; control labels remain available to assistive technology.

## Checks and limitations

- Storefront test suite: 168/168 passing (including Hero and Banner List isolation checks).
- Whole-repo TypeScript and lint: passed; Next.js 16.4.2 production build passed.
- Rendered browser QA at 390 px and 1440 px: two banners, two interactive pagination dots, zero arrow/pause controls, `object-fit: cover`, and successful loaded source images (358×114 at mobile).
- Autoplay: first-to-second slide observed after 6.8 seconds; clicking the first dot selected it and kept it selected after another 6.5 seconds. Default rotation interval is 6 seconds.
- Visual review: no white letterboxing above/below banner image, tiny white pagination dots and adjacent slide peek, with artwork and embedded copy legible. Banner List stays unaffected by the Hero-only CSS.
- P3 follow-up: only two banners currently exist, so the first slide shows the neighboring preview on one side, whereas the reference sample includes neighbors on both sides. Optional future wraparound previews require careful handling of duplicated media, analytics and accessible links.
- Source reference and implementation screenshots have different aspect crops and artwork; this is a design-pattern comparison, not pixel-identical branding.

final result: passed

## Homepage Template Admin — 2026-10-27

- Reference: three owner-supplied Admin screenshots (`image(20261027-110607).png`, `image(20261027-110654).png`, `image(20261027-110716).png`) showing one add-section form, content search, ordered list with titles/type labels and active/edit/remove actions. The brief explicitly requested a modern rendition of the management structure, rather than pixel-exact reproduction of the older interface.
- Rendered evidence: `test-results/admin-visual-audit/home-template-desktop.png`, `home-template-mobile.png`, `home-template-composer-demo-desktop.png`, and `home-template-composer-demo-mobile.png` in the feature-worktree QA output. Desktop 1440px and mobile 390px captures were opened and compared to the reference, including the two-row interactive state.
- P1/P2 review: the composer and management rows maintain clear RTL grouping, compact type labels and selected-source summaries, keyboard reorder controls and mobile action wrapping. The primary save/apply affordance was compacted on desktop to avoid a full-width fixed overlay. No blocking P0/P1/P2 visual defect remained in the inspected capture.
- Interaction QA: isolated browser execution added two unsaved Category rows, edited/toggled one, reordered the other, confirmed both placement-only deletions and discarded the dirty local draft. Both the full visual-audit browser route and the accessibility-only route completed the interaction flow without JS exceptions or Admin HTTP 5xx.
- Automated image comparisons: `--visual-audit` reports 20/20 differences against historical golden files across Admin (including pre-existing missing and stale baselines). No golden file was silently replaced; Admin route/accessibility check passed separately with `--accessibility-only`. Scope acceptance here is the owner-approved modern visual pattern and examined desktop/mobile states, not historical pixel equality.
- Verification: Admin 62/62 unit tests, typecheck, lint, build, Prettier and `git diff --check` passed. Production publishing and real provider data are outside the isolated QA scope.
- P3 follow-up: confirm the presentation against the real non-empty local merchandising dataset with the owner; the QA fixture has no active Collections by default. Pre-existing global Admin visual baselines need a separate controlled refresh.

final result: passed
