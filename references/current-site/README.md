# Current-site reference artifacts

Captured 2026-09-11 from public Daromarket URLs. These are **current-state evidence**, never approved future design assets. No screenshots or responsive renders were possible because no browser was connected.

## Index

- [URL inventory CSV](url-inventory.csv): requested/normalized/final URLs, initial/final HTTP status, title, canonical, robots, classification, provenance, query names and time.
- [Crawl summary JSON](crawl-summary.json): counts, sitemap overlap and pattern discovery.
- [Human URL inventory](../../docs/discovery/url-inventory.md): links to all representative page captures.
- [Temporary cart session](cart-session/README.md): nine separate stateful observations, including verified removal and empty-cart cleanup.
- [Methodology](../../docs/discovery/methodology.md): evidence definitions, sanitization, limitations and collection history.
- [Validation](../../docs/testing/phase-01-validation.md).

## Capture groups

| IDs | Scope / source | Representative artifacts |
| --- | --- | --- |
| E001 | robots.txt including declared sitemap and disallow rules | [JSON](captures/E001.json), [text snapshot](captures/E001.txt) |
| E002–E003 | Sitemap alias/index and redirect evidence | [Alias](captures/E002.json), [index](captures/E003.json) |
| E004–E007 | Homepage and HTTP/www normalization | [Homepage](captures/E004.json), [HTTP](captures/E005.json), [www](captures/E006.json), [HTTP www](captures/E007.json) |
| E008–E024 | All 17 leaf sitemaps, parsed direct locations/image-location counts | [Post](captures/E008.json), [pages](captures/E010.json), [products](captures/E011.json), [article categories](captures/E020.json), [product categories](captures/E021.json), [local](captures/E024.json) |
| E025–E041 | Shop/sale/cart/account/contact/blog/category/brand/FAQ/wishlist/comparison | [Shop](captures/E025.json), [account](captures/E028.json), [FAQ](captures/E039.json) |
| E042–E051 | Empty checkout, tracking, static/legacy/test content and two articles | [Checkout](captures/E042.json), [tracking](captures/E043.json), [test page](captures/E049.json), [article](captures/E050.json) |
| E052–E058 | Seven unique representative PDPs | [Discounted](captures/E053.json), [unavailable](captures/E054.json), [unpriced](captures/E055.json), [variable](captures/E058.json) |
| E059–E064 | Deep taxonomy, pagination, sorting, stock, price, combined filters | [Page 2](captures/E060.json), [combination](captures/E064.json) |
| E065–E071 | Generic search character pairs/typo/no-result/empty states | [Query](captures/E065.json), [no result](captures/E070.json) |
| E072–E079 | Slash redirects, actual search fields, variants, article category, category pagination, shortcut label | [Search fields](captures/E074.json), [variant](captures/E075.json), [404](captures/E077.json) |
| E080–E089 | Actual product-form search cases, sort/page transitions, working article category | [Product query](captures/E080.json), [empty](captures/E086.json), [page 2](captures/E088.json), [working category](captures/E089.json) |
| C001–C009 | Isolated anonymous cart add, quantity update, reload, populated checkout GET and removal | [Session index](cart-session/README.md), [checkout](cart-session/C007.json), [cleanup](cart-session/C009.json) |

The 17 leaf sitemaps expose 2,515 unique locations (including one location-data KML URL) rather than 2,515 verified pages. The 89 read-only captures include one repeated homepage capture and 19 sitemap responses, not 89 unique page types. With nine separate cart-session captures, there are 98 response records in total. Primary sources are recorded inside each JSON; extracted values may include hidden source content.

## Reproducibility and preservation

Explicit capture plans: [01](plan-01.json), [02](plan-02.json), [03](plan-03.json), [04](plan-04.json), [05](plan-05.json), [06](plan-06.json). These are bounded request lists, not application configuration or mock products.

Use the [capture script](../../scripts/capture-current-site.py) only after reading current robots and methodology. It preserves existing IDs rather than overwriting evidence. Future captures need new IDs/plans and documented context. No cookie jar, full HTML dump, payment data or authentication values are stored on disk. The separate cart session used an in-memory cookie jar, discarded after verified cleanup. Response SHA256 hashes refer to original response bytes; capture JSON is a sanitized extraction, not the original HTML.

This area remains suitable for later authorized screenshots, complete URL exports, raw sitemap snapshots if needed, metadata/structured-data samples and navigation captures. Store future private exports only through an approved data-handling workflow.
