# Storefront Hybrid Load More Navigation

Date: 2026-10-05

Status: **Implemented for SF-BL-026**.

## Goal

Keep the low-friction `نمایش محصولات بیشتر` interaction without turning PLP/Search pagination into an opaque infinite-scroll state. Every progressively loaded page retains a durable page URL, server-renderable fallback, SEO pagination semantics and recoverable browser history.

## Interaction contract

- The existing `rel="next"` control remains a real anchor. JavaScript-disabled navigation and modified clicks continue to open the canonical next page normally.
- A normal click loads the next page through the existing first-party Storefront API and appends only new ProductCards.
- After a successful progressive load, the browser URL advances to the real `?page=N` URL through History API state rather than inventing a private client-only route.
- The page canonical is synchronized to that same durable URL.
- The visible previous-page link follows the current progressive page, not only the initial server-rendered page.
- Product links remain ordinary canonical anchors.

## Back/forward and scroll recovery

Each same-document progressive history entry records only bounded navigation state:

- listing identity derived from the URL with `page` removed;
- server-rendered base page;
- current loaded page;
- scroll position.

Fetched page entries are cached only in the mounted listing component. Browser Back/Forward reconstructs the already loaded range from that cache and restores the recorded scroll position. If a history entry cannot be reconstructed safely, the Storefront falls back to a real page reload instead of fabricating partial results.

Before leaving through a ProductCard link or on `pagehide`, the current scroll position is persisted into the existing history entry. Existing Next.js history state is preserved rather than replaced wholesale.

## SEO and crawlability

This implementation does not replace server pagination.

- Direct `?page=N` requests remain SSR-authoritative.
- `rel="next"` / `rel="prev"` remain crawlable anchors.
- Canonical URLs continue to be page-specific.
- Existing sort/filter canonical and `noindex` rules remain unchanged.
- No IntersectionObserver auto-loading or crawler-only alternate content is introduced.

## Accessibility

- Load More remains a named keyboard-focusable link with the existing minimum touch-target treatment.
- Loading state continues to use `aria-busy`.
- Successful progressive loads announce the loaded page and current rendered result count through a polite live region.
- Error handling preserves the direct next-page URL as a recovery path.
- No automatic content injection occurs merely because the user scrolls.

## Validation

- Storefront typecheck: PASS.
- Storefront unit/regression tests: **69/69 PASS**.
- Next.js production test build: PASS.
- Real Chrome Storefront shell/browser test: PASS across the existing 13-viewports matrix.
- The browser test explicitly validates page 1 → Load More page 2 → Back → Forward, ProductCard count restoration, durable URL changes, canonical synchronization, prev/next links and the live announcement.
- Repository format/integrity/diff checks are required before publication.

## Result

SF-BL-026 is implemented as a hybrid progressive navigation layer rather than pure infinite scroll. SEO pagination stays server-authoritative while ordinary shoppers can progressively reveal products without losing durable navigation state.
