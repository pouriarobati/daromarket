# Technical SEO current state

Audit date: 2026-09-11. Evidence is a bounded anonymous HTTP sample, not Search Console coverage, a ranking audit, or a full crawl. Severity describes **potential impact**, not verified traffic loss. See [methodology](../discovery/methodology.md) and [inventory](../discovery/url-inventory.md).

## Access, robots, and sitemaps

**Observed:** HTTPS non-www is the canonical host in samples. HTTP/non-www, HTTPS/www, and HTTP/www homepage requests each 301-redirect to HTTPS/non-www (E005–E007). Shop and sampled product no-slash forms 301-redirect to slash forms (E072/E073). This sample does not prove behavior for every route.

[E001](../../references/current-site/captures/E001.json) returns 200 and disallows commerce log/upload transient directories, add-to-cart query patterns, and wp-admin, with an admin-ajax exception. It declares `https://daromarket.com/sitemap_index.xml`. These rules were respected; no admin/log directories or add-to-cart mutation URLs were crawled.

Both `/sitemap.xml` and `/sitemap_index.xml` resolve to the same 17-child inventory; see E002/E003 for actual redirects. All 17 leaf files return 200. They contain **2,595 location entries / 2,515 unique normalized locations**. The product files contain overlaps, so sitemap entry count is not a product count. The public shop displays 1,754 results, while unique product URLs in the sitemap sample number 1,673; scope/publication differences require investigation before calling individual products missing.

Page sitemap E010 contains cart, checkout, account, wishlist/comparison, legacy and test pages. A sitemap inclusion is not proof of an intended indexable page.

## Representative metadata and schema

| Surface | Title / description | Canonical / robots | Headings and structured data |
| --- | --- | --- | --- |
| Homepage E004/E074 | Branded title; description is only `طبق هدفت` | Self; index/follow | No H1 captured; many H3/H4 and footer H2s; Organization, WebSite/SearchAction, WebPage, and Article schema |
| Shop/categories E025/E032–E036 | Page-specific titles; category copy/description varies | Self; index/follow | Main H1 absent in several listing samples; listing/breadcrumb-related schema varies by template |
| Shop page 2 E060 | Same shop title as page 1 | Page-2 self-canonical; index/follow | Distinct 13–24 result range and product links |
| Facets/sort E026/E061–E064 | Shop title reused | Base shop canonical; index/follow | Finite sampled state changes; unrestricted combination space unquantified |
| Simple PDP E052/E053/E054 | Product-specific title/description and OG fields | Self; index/follow | Product H1; Product/Offer schema; HTML breadcrumb but no captured BreadcrumbList JSON-LD |
| Unpriced PDP E055 | Product-specific metadata | Self; index/follow | Product exists but no Offer; no main price in source |
| Variable PDP E058 | Product-specific metadata | Parent self-canonical; index/follow | ProductGroup and two variant offers; parent SKU shown unknown |
| Search E065–E071/E080–E088 | Query-derived titles | No canonical captured; noindex/follow | Mixed generic results versus product PLP; empty generic title has only site suffix |
| Cart/account E027–E029 | Cart/login titles | No canonical captured; noindex/follow | Empty cart or auth gate |
| Articles E050/E051 | Topic-specific titles/descriptions and OG fields | Self; index/follow | H1/sections and BlogPosting graph; no captured BreadcrumbList JSON-LD |
| FAQ/test E039/E049 | FAQ generic metadata; test description is placeholder | Self; index/follow | Placeholder content is a content-quality finding |
| Wishlist/comparison E040/E041 | Page-specific utility titles | Self; index/follow | Anonymous empty content |

No Rich Results Test, accessibility certification, Core Web Vitals field measurement, or actual Google-selected canonical was performed. Structured-data presence is not validation of eligibility or correctness.

## Findings register

| ID | Severity | Evidence level / finding | Impact and follow-up requirement |
| --- | --- | --- | --- |
| SEO-SD-001 | High | Observed: E058/E075/E076 variant Offer `priceValidUntil=1406-10-10`; simple samples use `2027-12-31`. Inferred: a Persian-calendar value may have leaked into a machine-readable date. | The literal year is far in the past if interpreted as Gregorian. Validate source calendar and conversion; do not blindly reproduce it. SEO-DATA-001 requirement in functional register. |
| SEO-SM-001 | High | Observed: E077, `/category/دسته‌بندی-نشده/`, is in E020's sitemap but returns 404. E089 confirms another article category returns 200. | Sitemap integrity issue for the sampled route, not evidence all archives fail. Require sitemap/status reconciliation. |
| SEO-CONT-001 | High | Observed: E049's sitemap-listed test page is 200/indexable with placeholder description. E039 has placeholder FAQ answers. | Indexable low-value/unapproved content and unreliable policy guidance; validate content ownership/status before migration. |
| SEO-FACET-001 | Medium | Observed: filters/sorts/display/page-size combinations are linked; samples are indexable with base canonical. Stock/price/view links often nofollow; sort links not. | Inferred crawl-expansion risk. Quantify with logs/Search Console; canonicals alone do not establish that crawl volume is controlled. |
| SEO-SM-002 | Medium | Observed: sitemap includes noindex cart/account and checkout redirect destinations (E010/E027/E028/E042). | Sitemap/indexing intent inconsistency; define eligible URLs after business/SEO review. |
| SEO-SM-003 | Medium | Observed: 80 duplicate normalized leaf-sitemap location entries overall, with overlapping product maps. | Inefficient/inconsistent inventory; reconcile before defining migration input. Not 80 proven duplicate live products. |
| SEO-IA-001 | Medium | Observed: current/legacy homepage and two blog landings coexist with separate self-canonicals. | Potential overlap or intentional distinct entry points. Traffic/content comparison required before changing URLs. |
| SEO-META-001 | Medium | Observed: homepage description is extremely short; multiple sampled listing pages have no H1; shop pagination repeats title. | Template-specific semantics/content review needed; no claim of an algorithmic penalty. |
| SEO-UTIL-001 | Low | Observed: empty wishlist/comparison and public tracking entry are indexable. | Verify whether these utilities are intended search landing pages. |
| SEO-SEARCH-001 | Low | Observed: WebSite SearchAction omits `post_type=product`, unlike the header form; generic search mixes articles/products. | Search intent mismatch in declared behavior; validate preferred target and content-search scope. |
| SEO-HOST-001 | Informational | Observed: canonical HTTPS/non-www homepage and sampled slash redirects work. | Preserve candidate behavior and test broader URL corpus later. |
| SEO-MONEY-001 | Informational | Observed: 158,300 Toman UI corresponds to 1,583,000 IRR schema in E053. | Preserve explicit monetary units; this sample is consistent, not a tenfold price defect. |
| SEO-AUTH-001 | High | Observed: E028/E029 auth redirect chains downgrade HTTPS to HTTP before returning to HTTPS. | Primarily a transport/security finding; require HTTPS-only sensitive-route redirects. No credential transmission was tested. |
| SEO-A11Y-001 | Medium | Observed: shared viewport meta on E004/E074 includes maximum-scale=1 and user-scalable=no. | Accessibility risk requiring rendered zoom/reflow validation; no claim of a specific ranking effect. |

**Critical:** no site-wide deindexation, complete outage, or confirmed systemic transaction/security breach was established by this bounded sample. Do not manufacture Critical findings to fill the severity scale.

## Reference guidance and limits

Google describes how faceted combinations can consume crawling resources in its [faceted navigation guidance](https://developers.google.com/crawling/docs/faceted-navigation). Its [Product snippet documentation](https://developers.google.com/search/docs/appearance/structured-data/product-snippet) specifies Offer/date and product-data expectations. These inform recommendations; they are not observations of Daromarket's indexing.

Candidate preservation is documented [separately](url-preservation-candidates.md). No redirects, sitemap configuration, content, robots rules, or production SEO behavior were changed. No migration design has been selected.
