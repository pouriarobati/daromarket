# Hero Carousel visual QA — 2026-10-24

## Reference and implementation

- Source visual truth: `/workspace/scratch/7fdc19225fa9/upload/image(20261024-145107).png` (623 × 266 px, Snapp Market mobile carousel).
- User-reported Daromarket screenshots: `image(20261024-153237).png` (550 × 164 px) and `image(20261024-153303).png` (1854 × 630 px).
- Before-state implementation screenshot: `D:\Daromarket\cache\hero-before-390.png` (358 × 119 px carousel crop, viewport 390 × 920 CSS px, DPR 1); desktop `D:\Daromarket\cache\hero-before-1440.png` (1376 × 459 px crop, viewport 1440 × 920 CSS px, DPR 1).
- After-state implementation screenshot: **unavailable**. The Windows Docker service is stopped and the Postgres, test Postgres and S3 containers exited with code 255. API `health/live` returns 200 but `health/ready` returns 503; Storefront fails to render the Home content. Do not interpret static test success as visual sign-off.
- State: first Hero slide, two banners present in the last healthy browser session. The reference shows adjacent-slide peeks and compact white pagination dots.

## Findings and changes made (pending live visual confirmation)

- **P1 — Intrusive controls:** The implementation added large overlay arrows and a pause button absent from the target. JSX and corresponding CSS selectors were removed. Carousel remains swipeable and has individually labelled pagination dots.
- **P1 — White strips in image frame:** Source image measured around 320:103 while the configured frame was 3:1. `object-fit: contain` introduced letterboxing. Only the multi-image Hero now uses `object-fit: cover`; the Banner List image behavior is preserved. Potential side cropping with strongly mismatched assets must be checked against marketing text.
- **P2 — No preview of adjacent slides:** Slides previously occupied 100% of the scroll viewport. Scoped symmetric horizontal padding, a gap, centered snapping and center-relative scroll deltas now expose part of the next slide.
- **P2 — Oversized dark pagination:** Pagination pills were reduced to small, high-contrast dots with a subtle shadow and no large dark background.

## Required fidelity surface review

- Typography: Existing site fonts and banner asset text remain unchanged; no replacement text overlay was introduced.
- Spacing: Horizontal peek is implemented; final mobile and desktop crops require runtime capture.
- Color: Existing design tokens preserved; pagination uses white with contrast shadow.
- Image: Hero alone uses cover; verify that promotional text is not cropped at all responsive ratios.
- Copy: No marketing copy changed; control labels remain available to assistive technology.

## Checks and limitations

- Storefront test suite: 168/168 passing (including Hero and Banner List isolation checks).
- Whole-repo TypeScript and lint: passed.
- Storefront production build (Next.js 16.4.2): passed without runtime database access.
- Browser-rendered after-state, responsive visual alignment, and manual swipe/dot interactions: **blocked by stopped Docker dependencies**.
- Pixel density normalization: source 623×266 and implementation 358×119 are different crops. Do not infer pixel-perfect parity from these sizes; recapture the same visible portion after services are restored.
- Do not merge or publish solely on this report. Resume design QA after infrastructure is intentionally restarted without disrupting parallel WSL/memory work.

final result: blocked
