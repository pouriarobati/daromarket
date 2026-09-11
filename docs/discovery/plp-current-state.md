# Category and product listings

Evidence: [E025](../../references/current-site/captures/E025.json)/[E026](../../references/current-site/captures/E026.json), E032–E038, E059–E064, E078/E079. **Observed** unless explicitly labeled otherwise.

## Representative coverage

| Surface | Result count shown at capture | Evidence |
| --- | --- | --- |
| All products | 1–12 of 1,754 | E025 |
| Sale listing | 1–12 of 378 | E026 |
| Supplements | 1–12 of 647 | E032 |
| Cosmetics/hygiene | 1–12 of 807 | E033 |
| Mother/child | 1–12 of 13 | E034 |
| Sports/bodybuilding | 1–12 of 91 | E035 |
| Women's supplements | 1–12 of 66 | E036 |
| Simorgh brand | 1–12 of 88 | E038 |
| In-stock shop | 1–12 of 499 | E062 |
| Price 0–1,564,200 | 1–12 of 1,684 | E063 |
| In-stock + same price range + ascending price | 1–12 of 449 | E064 |
| Shop page 2 | 13–24 of 1,754 | E060 |

Counts are displayed search/listing results, not independent database counts or proof of exact inventory. Categories can overlap.

## Controls and URLs

- Stock/sale links: `stock_status=instock` and `onsale`.
- Numeric range fields: `min_price`, `max_price`; linked presets also expose these values.
- Sorting links: `orderby=popularity`, `rating`, `date`, `price`, `price-desc`. Ascending price was requested in E061; detailed comparator/null-price ordering needs validation.
- Page-size links offer 9, 24, and 36 alongside the current 12-item display. View links use `shop_view=grid&per_row=2|3|4`. These links were inventoried but not all combinations fetched.
- Pagination uses actual anchors such as `/shop/page/2/`; E060/E078 demonstrate distinct second-page results. Infinite loading is not required to discover those HTML links; client-side enhancements remain unknown.
- Brand filter heading and brand destinations are present; no unobserved attribute-filter implementation is assumed.

Product cards expose title/PDP link, media, price where present, sale labels, wishlist/comparison/quick-view affordances, and add-to-cart, more-information, or choose-options controls depending on the product. Card/PDP price parity was spot checked for E053/E054; not guaranteed across the entire catalog.

## Content, crawlability, and taxonomy

Nested category slugs/breadcrumbs encode hierarchy. E033/E035/E036 include category prose with differing depth; not every category has equivalent copy. E059 is a deeper whey category. The E079 destination name differs from its homepage shortcut label.

Sampled listing pages and query variants return 200 with index/follow. Filter/sort states canonicalize to their base shop URL; E060 has a page-2 self-canonical. Many stock/price/view/page-size links have nofollow, but sorting/pagination links are crawlable anchors without that rel value. Robots does not block these facet families.

**Inferred risk:** combinations of price, stock, sort, display, and pagination can create many URLs; this is a demonstrated parameter space, not measured Google crawl waste. Search Console/log data is needed to quantify impact. Preserve observations for later policy decisions; no migration strategy is selected here.
