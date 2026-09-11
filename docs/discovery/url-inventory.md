# URL inventory

Observed capture date: 2026-09-11. See [methodology](methodology.md), [CSV](../../references/current-site/url-inventory.csv), and [machine-readable summary](../../references/current-site/crawl-summary.json).

89 captures; 88 distinct normalized request URLs; 69 HTML captures; 62 distinct final HTML URLs (including error pages). Robots and both sitemap entry points were checked; all 17 linked sitemap files were read.

Separate from this read-only URL inventory, [the authorized temporary cart session](../../references/current-site/cart-session/README.md) records 9 additional responses (add, quantity update, reload, checkout view and verified removal). The combined evidence total is 98 responses, not distinct pages. Cart-session states are indexed separately because a URL alone does not identify a session state.

The leaf sitemaps contain 2595 location entries, representing 2515 unique normalized locations. These are discovered URLs, not fully crawled pages. The CSV inventories only explicitly requested representatives; capture JSON preserves the sitemap location lists.

## Interpretation

The CSV records original and normalized URLs, initial and final HTTP status, final URL, title, canonical, robots, classification, discovery source, query names, and capture time. Redirects are in individual captures. Normalization lowercases scheme/host, uppercases path percent escapes, encodes Unicode, and drops fragments; it preserves query order and trailing slashes. It does not assume redirects or merge functional filters. Blank metadata means not present in the captured response, not an inferred default.

## Representatives

| Evidence | Requested path / host | Classification | Initial → final HTTP | Robots |
| --- | --- | --- | --- | --- |
| [E004](../../references/current-site/captures/E004.json) | `/` | Homepage / host check | 200 → 200 | index, follow |
| [E005](../../references/current-site/captures/E005.json) | `http://daromarket.com/` | Homepage / host check | 301 → 200 | index, follow |
| [E006](../../references/current-site/captures/E006.json) | `https://www.daromarket.com/` | Homepage / host check | 301 → 200 | index, follow |
| [E007](../../references/current-site/captures/E007.json) | `http://www.daromarket.com/` | Homepage / host check | 301 → 200 | index, follow |
| [E025](../../references/current-site/captures/E025.json) | `/shop/` | Shop / listing state | 200 → 200 | index, follow |
| [E026](../../references/current-site/captures/E026.json) | `/shop/?stock_status=onsale` | Shop / listing state | 200 → 200 | index, follow |
| [E027](../../references/current-site/captures/E027.json) | `/cart/` | Empty cart | 200 → 200 | noindex, follow |
| [E028](../../references/current-site/captures/E028.json) | `/my-account/` | Account / authentication gate | 302 → 200 | noindex,follow |
| [E029](../../references/current-site/captures/E029.json) | `/my-account/orders/` | Account / authentication gate | 302 → 200 | noindex,follow |
| [E030](../../references/current-site/captures/E030.json) | `/contactus/` | Contact | 200 → 200 | index, follow |
| [E031](../../references/current-site/captures/E031.json) | `/blog-post/` | Blog landing | 200 → 200 | index, follow |
| [E032](../../references/current-site/captures/E032.json) | `/product-category/مکمل/` | Category listing | 200 → 200 | index, follow |
| [E033](../../references/current-site/captures/E033.json) | `/product-category/آرایشی-بهداشتی/` | Category listing | 200 → 200 | index, follow |
| [E034](../../references/current-site/captures/E034.json) | `/product-category/مادر-کودک/` | Category listing | 200 → 200 | index, follow |
| [E035](../../references/current-site/captures/E035.json) | `/product-category/مکمل-بدنسازی/` | Category listing | 200 → 200 | index, follow |
| [E036](../../references/current-site/captures/E036.json) | `/product-category/مکمل/مکمل-های-بانوان/` | Category listing | 200 → 200 | index, follow |
| [E037](../../references/current-site/captures/E037.json) | `/brand/درمالیفت/` | Brand listing | 200 → 200 | index, follow |
| [E038](../../references/current-site/captures/E038.json) | `/brand/سیمرغ-داروی-عطار/` | Brand listing | 200 → 200 | index, follow |
| [E039](../../references/current-site/captures/E039.json) | `/سوالات-متداول/` | FAQ | 200 → 200 | index, follow |
| [E040](../../references/current-site/captures/E040.json) | `/علاقه-مندی-ها/` | Wishlist | 200 → 200 | index, follow |
| [E041](../../references/current-site/captures/E041.json) | `/مقایسه/` | Comparison | 200 → 200 | index, follow |
| [E042](../../references/current-site/captures/E042.json) | `/checkout/` | Checkout entry | 302 → 200 | noindex, follow |
| [E043](../../references/current-site/captures/E043.json) | `/order_tracking/` | Order tracking | 200 → 200 | follow, index |
| [E044](../../references/current-site/captures/E044.json) | `/certificate/` | Certificates | 200 → 200 | index, follow |
| [E045](../../references/current-site/captures/E045.json) | `/blog/` | Blog landing | 200 → 200 | index, follow |
| [E046](../../references/current-site/captures/E046.json) | `/پشتیبانی/` | Support | 200 → 200 | index, follow |
| [E047](../../references/current-site/captures/E047.json) | `/تخفیفات-دارومارکت/` | Promotion landing | 200 → 200 | index, follow |
| [E048](../../references/current-site/captures/E048.json) | `/برگه-اصلی/` | Legacy homepage | 200 → 200 | follow, index |
| [E049](../../references/current-site/captures/E049.json) | `/تست/` | Test page | 200 → 200 | index, follow |
| [E050](../../references/current-site/captures/E050.json) | `/انواع-مکمل-منیزیم/` | Article / root content | 200 → 200 | index, follow |
| [E051](../../references/current-site/captures/E051.json) | `/بهترین-قرص-کلسیم-ایرانی/` | Article / root content | 200 → 200 | index, follow |
| [E052](../../references/current-site/captures/E052.json) | `/product/کپسول-گرناهیر-پریمیوم-آدریان-30-عددی/` | Product detail | 200 → 200 | follow, index |
| [E053](../../references/current-site/captures/E053.json) | `/product/قطره-فروزومال-15-میلی-گرم-سیمرغ-داروی-عط/` | Product detail | 200 → 200 | follow, index |
| [E054](../../references/current-site/captures/E054.json) | `/product/پودر-پروتئین-وی-گلد-دوبیس2270-گرمی/` | Product detail | 200 → 200 | follow, index |
| [E055](../../references/current-site/captures/E055.json) | `/product/قطره-آهن-هموزوم-فورت-وندا-فارمد-30-میلی-ل/` | Product detail | 200 → 200 | index, follow |
| [E056](../../references/current-site/captures/E056.json) | `/product/آنتی-آکنه-اورین-پوست-چرب/` | Product detail | 200 → 200 | index, follow |
| [E057](../../references/current-site/captures/E057.json) | `/product/اسپری-ضد-آفتاب-صورت-و-بدن-کودکان-spf50/` | Product detail | 200 → 200 | index, follow |
| [E058](../../references/current-site/captures/E058.json) | `/product/قرص-اپتی-وومن-گلدن-لایف/` | Product detail | 200 → 200 | follow, index |
| [E059](../../references/current-site/captures/E059.json) | `/product-category/مکمل-بدنسازی/پروتئین-protein/پروتئین-وی-whey-protein/` | Category listing | 200 → 200 | index, follow |
| [E060](../../references/current-site/captures/E060.json) | `/shop/page/2/` | Shop / listing state | 200 → 200 | index, follow |
| [E061](../../references/current-site/captures/E061.json) | `/shop/?orderby=price` | Shop / listing state | 200 → 200 | index, follow |
| [E062](../../references/current-site/captures/E062.json) | `/shop/?stock_status=instock` | Shop / listing state | 200 → 200 | index, follow |
| [E063](../../references/current-site/captures/E063.json) | `/shop/?min_price=0&max_price=1564200` | Shop / listing state | 200 → 200 | index, follow |
| [E064](../../references/current-site/captures/E064.json) | `/shop/?stock_status=instock&min_price=0&max_price=1564200&orderby=price` | Shop / listing state | 200 → 200 | index, follow |
| [E065](../../references/current-site/captures/E065.json) | `/?s=ویتامین` | Generic search | 200 → 200 | follow, noindex |
| [E066](../../references/current-site/captures/E066.json) | `/?s=ويتامين` | Generic search | 200 → 200 | follow, noindex |
| [E067](../../references/current-site/captures/E067.json) | `/?s=کلسیم` | Generic search | 200 → 200 | follow, noindex |
| [E068](../../references/current-site/captures/E068.json) | `/?s=كلسیم` | Generic search | 200 → 200 | follow, noindex |
| [E069](../../references/current-site/captures/E069.json) | `/?s=کلسیمم` | Generic search | 200 → 200 | follow, noindex |
| [E070](../../references/current-site/captures/E070.json) | `/?s=دارومارکتناموجودzzq987` | Generic search | 200 → 200 | follow, noindex |
| [E071](../../references/current-site/captures/E071.json) | `/?s=` | Generic search | 200 → 200 | follow, noindex |
| [E072](../../references/current-site/captures/E072.json) | `/shop` | Shop / listing state | 301 → 200 | index, follow |
| [E073](../../references/current-site/captures/E073.json) | `/product/قطره-فروزومال-15-میلی-گرم-سیمرغ-داروی-عط` | Product detail | 301 → 200 | follow, index |
| [E074](../../references/current-site/captures/E074.json) | `/` | Homepage / host check | 200 → 200 | index, follow |
| [E075](../../references/current-site/captures/E075.json) | `/product/قرص-اپتی-وومن-گلدن-لایف/?attribute_pa_number=30` | Product variant URL | 200 → 200 | follow, index |
| [E076](../../references/current-site/captures/E076.json) | `/product/قرص-اپتی-وومن-گلدن-لایف/?attribute_pa_number=60` | Product variant URL | 200 → 200 | follow, index |
| [E077](../../references/current-site/captures/E077.json) | `/category/دسته‌بندی-نشده/` | Article category | 404 → 404 | follow, noindex |
| [E078](../../references/current-site/captures/E078.json) | `/product-category/مکمل/page/2/` | Category listing | 200 → 200 | index, follow |
| [E079](../../references/current-site/captures/E079.json) | `/product-category/مکمل-های-ورزشی/` | Category listing | 200 → 200 | index, follow |
| [E080](../../references/current-site/captures/E080.json) | `/?s=ویتامین&post_type=product` | Product search | 200 → 200 | follow, noindex |
| [E081](../../references/current-site/captures/E081.json) | `/?s=ويتامين&post_type=product` | Product search | 200 → 200 | follow, noindex |
| [E082](../../references/current-site/captures/E082.json) | `/?s=کلسیم&post_type=product` | Product search | 200 → 200 | follow, noindex |
| [E083](../../references/current-site/captures/E083.json) | `/?s=كلسیم&post_type=product` | Product search | 200 → 200 | follow, noindex |
| [E084](../../references/current-site/captures/E084.json) | `/?s=کلسیمم&post_type=product` | Product search | 200 → 200 | follow, noindex |
| [E085](../../references/current-site/captures/E085.json) | `/?s=دارومارکتناموجودzzq987&post_type=product` | Product search | 200 → 200 | follow, noindex |
| [E086](../../references/current-site/captures/E086.json) | `/?s=&post_type=product` | Product search | 200 → 200 | follow, noindex |
| [E087](../../references/current-site/captures/E087.json) | `/shop/?s=ویتامین&post_type=product&orderby=price` | Product search | 200 → 200 | follow, noindex |
| [E088](../../references/current-site/captures/E088.json) | `/page/2/?s=ویتامین&post_type=product` | Product search | 200 → 200 | follow, noindex |
| [E089](../../references/current-site/captures/E089.json) | `/category/پوست،مو-و-ناخن/` | Article category | 200 → 200 | index, follow |

## Important patterns

- `/product/{slug}/` and observed `?attribute_pa_number=30` / `60` variant links.
- `/product-category/{ancestor...}/{slug}/`, including nested taxonomy and `/page/{n}/`.
- `/brand/{slug}/`, `/shop/`, `/shop/page/{n}/`.
- `stock_status`, `min_price`, `max_price`, `orderby`, `per_page`, `shop_view`, and `per_row` on listing links; only the documented sample was fetched.
- `/?s={query}&post_type=product` is the observed product-search form; `/?s={query}` is generic search. Search pagination can use `/page/{n}/?s=...&post_type=product`; sorting can switch to `/shop/?s=...&post_type=product&orderby=...`.
- `/cart/`, `/checkout/`, `/my-account/`, `/my-account/orders/`, `/order_tracking/` and observed login parameters.
- `/blog-post/`, `/blog/`, root Persian article slugs, `/category/{slug}/`, and informational/legacy Persian root paths.

No private account URLs, legal policy URLs, or unseen routes have been invented. Registration/password-recovery links and forms were observed but not submitted. See [preservation candidates](../seo/url-preservation-candidates.md).
