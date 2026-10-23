# Storefront design fixes — 2026-10-23

## Scope and inputs

Owner request: implement `storefront-design-fixes-2026-10-23.md` in the existing commerce project. Its newer decisions supersede presentation recommendations in the October 22 audit. The owner separately confirmed that marketing consent covers **SMS only**. The 14 referenced screenshots were not available in the supplied task directory; they are not reconstructed or treated as inspected evidence.

Baseline: `07aa09c0c73468a0020a7bc3d6c7a0b610511b5f`. Work took place on `fix/storefront-design-20261023` in a dedicated worktree after inventorying main, remotes and other worktrees. Existing unmerged worktrees were preserved. Graphify was consulted before code investigation; its promoted index was `e41f089`, so findings were checked against current source. No production deployment, provider activation, schema migration or taxonomy rewrite is included.

## Dispositions

| Request | Implementation / evidence boundary |
| --- | --- |
| Dietary category failure | Reproduced through `/product-category/dietary-supplements/`: route resolution succeeded, category API returned 503. The local category has 130 active brands; Catalog rejected any facet result over 100. Keep the 101-row probe, retain a selected brand in that window, and let the existing bounded facet projection report truncation. The actual category now returns 596 products. A rollback-only PostgreSQL regression covers >100 brands and selected-brand counts. |
| Missing child categories | Read-only source inspection found five active direct children for each of «مکمل ها» and «مکمل بدنسازی», and zero for the other nine roots. Existing relationships render; no missing relationships were fabricated. More hierarchy requires approved catalog data. |
| Service failure states | Directory/document clients expose localized retry controls. The standalone resolver's real 503 fallback is styled, noindex and retryable; it does not turn failures into a successful empty category. |
| Mobile cart overlap | At widths through 768px the authoritative price occupies its own full row and quantity/remove controls follow. Long titles wrap; large values can wrap without overflowing. Shared cart recovery/totals are unchanged. Browser regression uses a long Persian title, quantity 123 and a large total at 320/390/768/1440px. |
| Shelf density and continuation | Mobile rails extend to the content edge with aligned headings, shorter images/cards and about two cards plus part of the third where width permits. Golden mobile decoration becomes a compact heading; desktop retains the original brand treatment. Existing sports and brand rails retain their order. |
| Relevant collection destinations | Both heading and end card use the exact existing collection route, supplied by an additive home DTO field. The existing collection API now supports 24-item pages using a bounded 25-row probe and stable owner-defined ordering. Previous/next are real links. No generic-search substitute is used. |
| Mini basket and bottom logo | Basket height/padding reduced, short «سبد خرید» action, existing safe-area/navigation coordination retained. Navigation uses the existing approved transparent emblem `/icon.png`, preserving its colors and ratio. |
| Scroll header | A 3-second idle timer restores the centered logo. Restored scroll on reload does not expand search until new user scroll activity. Focus/query keep search expanded; timers/listeners are cleaned up and small scroll deltas ignored. |
| Account selector/profile/consent | Compact native mobile/tablet section selector retains hash/back navigation and desktop sidebar. Save reads «ذخیره تغییرات». Optional stored consent is preserved, never preselected, and reads «پیشنهادها و تخفیف‌ها را برایم پیامک کن» after the owner's explicit SMS confirmation. |
| Wishlist/session management | Existing specific wishlist labels were retained after inspection. Session section is «دستگاه‌های واردشده» under security, with current-device marker, last activity and existing revoke/logout controls; expiry is removed from primary presentation only. |
| Category disclosure | Summary is the category name; a separate «همه محصولات این دسته» link distinguishes navigation from expansion. |
| Footer | Compact named eNAMAD verification link preserves its legitimate destination. Canonical phone is `05143344359`, isolated LTR with matching `tel:` URI, also used on PDP. Map action explicitly opens an address search using the exact existing address; it is not represented as verified coordinates or a verified place listing. |
| Banner delivery | Removed forced desktop aspect ratios that cropped artwork. Source ratio is reserved on the media container, separate from captions. Existing responsive candidates/sizes remain in use. Local additive backfill supplies genuine higher-resolution derivatives for four eligible originals; no upscaling or new artwork. See media evidence below. |
| Quick product view | Removed the tall empty toolbar space, moved the compact image outside the scrolling text, and retained close/wishlist overlays. Native dialog dismissal, focus containment and purchase controls remain. |
| Filter/sort | Removed only the recently added visible textual close button and its styles. Summary/backdrop/Escape, focus restoration and draft/apply behavior remain. No new modal design is implemented; separate visual proposals are supplied for a later decision. |

## Media evidence and local data scope

The previous wide delivery candidates stopped at 1280px. Two active originals are 2560×648, one is 1920×216, and one is 1323×216. `scripts/migration/extend-local-banner-media.mjs` adds only missing widths greater than 1280, bounded by the source width, for explicit active banner IDs. It defaults to a read-only plan and refuses non-development/non-loopback database and storage. On apply it verifies source SHA/size, uses bounded decoding, writes new content-addressed keys and atomically inserts each asset's derivative metadata. It preserves old bytes, keys, manifest version, text, links, provider settings and taxonomy. A failed database transaction can leave an unreferenced new object; rerun uses the same content key. No automatic deletion is performed.

Local application generated 12 WebP/JPEG candidates across the four assets, at original or reduced resolution. The two 2560px WebP images are 60,984 and 78,268 bytes. Other originals are 1000×321 or 1024×337 and cannot honestly become high-resolution sources. No dedicated mobile artwork was found. Small embedded text in a wide desktop banner still needs an approved mobile composition; this is an asset dependency, not an unresolved CSS downscaling claim.

Local evidence is retained outside Git under `D:\Daromarket\main\.local\storefront-design-20261023`: before/after images, browser receipts, source dimensions, backfill plan/application receipt and a comparison gallery. These are development fixtures/content and are not production evidence.

## Changed areas

- API: Catalog facet read, Merchandising collection offset, Storefront home/collection workflows and HTTP adapter; additive OpenAPI/generated contracts.
- Storefront: Home, Cart CSS, Header/Bottom Navigation/Basket/Footer/Category Directory, Account, Collection route/client/content, QPDP and the narrow MobileSheetDetails presentation revert; canonical store contact configuration.
- Infrastructure and tests: styled Storefront resolver fallback, isolated discovery-facet/collection integration regression, built-browser UX checks, aligned existing unit assertions and the explicit local banner helper.

## Validation and limitations

Pinned Node 24.21.0 / pnpm 12.3.4 and Playwright Chromium 156.0.8078.4 were verified. The complete Windows `pnpm check` passed before rebase: contracts, lint/typecheck, unit tests, 36 integration tests, clean/partial/replay migration rehearsal, all application builds, real commerce E2E, 27 Admin browser tests, seven UX browser groups, the 14-viewport accessibility gate, formatting and dependency audit. One Linux-specific runner test is skipped on Windows as designed. Repository integrity and `git diff --check` also pass.

Earlier failures are retained in local logs: the new eNAMAD wrapper needed an explicit accessible name for the existing E2E heuristic; the UX test needed to wait for the sheet's modal effect and to select product tiles rather than the hidden golden lead. The desktop golden heading was also corrected so its collection action is actually visible. The E2E emblem expectation now targets the approved transparent asset, and scrolling uses a real wheel interaction. The UX test moves the pointer into the resized viewport before sending wheel input. Native-dialog testing permits focus on browser chrome but rejects underlying page controls; Escape and icon close both restore trigger focus.

Actual local browser checks passed at 320×568, 390×844, 768×1024 and 1440×1000, with no horizontal page overflow. Four real collection destinations load, real guest-cart add/increase/reload/decrease/remove/reload persist, and the category route returns current results. At desktop DPR 2 the two eligible full-width banners load their real 2560px WebP candidates. The subsequent banner plan is empty, confirming the additive operation has no remaining work on those four IDs. Before/after captures and three **unimplemented** filter/sort wireframes are in the local comparison gallery.

During pre-publication inspection, main advanced independently to `b311c0b` with customer-review and checkout-recovery changes. Those changes must be preserved through safe feature rebase and combined verification; final release evidence is recorded after that reconciliation.

Account/large-cart stress tests use a synthetic DTO transport against the built Storefront; category, home, media and guest cart are also exercised against the real local API/database. Synthetic tests are not proof of real account authentication or outbound SMS delivery. Chromium emulation is not a physical-device/cross-engine/assistive-technology or human visual-approval claim. Real production remains outside scope.
