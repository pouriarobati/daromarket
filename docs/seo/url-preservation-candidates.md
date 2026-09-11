# URL preservation candidates

Status: **Recommendation** for investigation, not approved migration mappings. **Observed** route patterns come from [inventory](../discovery/url-inventory.md). Traffic, backlinks, conversions, crawl logs, and business importance are unavailable; “valuable” cannot be established from public visibility alone.

| Pattern / examples | Evidence | Why preserve as a candidate | Decision still needed |
| --- | --- | --- | --- |
| `https://daromarket.com/` and existing host/slash normalization | E004–E007/E072/E073 | Canonical entry and established normalization behavior | Confirm full redirect corpus without assuming all aliases match |
| `/product/{slug}/`, including Persian and mixed Latin/numeric names | E052–E058, product sitemaps | Product-intent pages, internal links, structured product identity | Stable legacy-to-future product mapping, archived/unpriced policy |
| `?attribute_pa_number=30` or `60` on parent PDP | E058/E075/E076 | Public structured variant URLs | Decide variant URL continuity and canonical policy without losing option intent |
| `/product-category/{ancestor...}/{slug}/` | E032–E036/E059 | Category landing copy, hierarchy, discovery links | Taxonomy changes must account for existing multi-level URLs |
| Category/shop `/page/{n}/` | E060/E078 | Distinct crawlable product sets and self-canonical pagination sample | Preserve reachable catalog coverage; no blanket page-1 canonical rule |
| `/brand/{slug}/` | E037/E038 and homepage | Brand-intent landing pages even though no brand sitemap file was declared | Validate all brands and traffic; avoid losing pages omitted from sitemap |
| `/shop/` and sale/availability/filter/sort parameters | E025/E026/E061–E064 | Existing discovery/bookmark behavior | Separate functional continuity from indexing eligibility; not every parameter combination needs indexing |
| `/?s=...`, `post_type=product`, search page/sort URLs | E065–E071/E080–E088 | Search links and form behavior | Preserve query semantics or intentionally document replacements; samples are noindex |
| Root Persian article slugs | E050/E051 and post sitemaps | Content-to-commerce internal links and potential organic traffic | Content/author/media mapping and review ownership |
| `/blog-post/`, `/blog/`, `/category/{slug}/` | E031/E045/E077/E089 | Existing editorial IA and incoming links may differ | Do not silently merge landings; investigate sitemap-listed 404 |
| `/contactus/`, FAQ, certificate/support routes | E030/E039/E044/E046 | Customer support/trust continuity | Replace unapproved placeholder copy through an approved content workflow |
| `/cart/`, `/checkout/`, `/my-account/`, `/my-account/orders/`, `/order_tracking/` | E027–E029/E042/E043 | Functional/bookmark continuity, not primarily ranking candidates | Auth/session/history compatibility; preserve privacy and correct redirect behavior |
| Persian wishlist/comparison and sale landing routes | E040/E041/E047 | Existing affordances and public URLs | Confirm scope and indexing policy separately |
| `/برگه-اصلی/`, `/تست/` | E048/E049 | Existing public URLs must be inventoried before retirement | Investigate value/purpose; inclusion here does **not** recommend keeping a test page indexable |
| Existing media paths under `/wp-content/uploads/...` | PDP/article image references | Embedded images and potential image-search/external links | Inventory media identities and usage before changing delivery paths; no storage provider chosen |

Before a migration plan, obtain the approved source-of-record exports, Search Console/analytics data, backlink evidence where available, and a validated taxonomy/product/content identity map. Do not drop paths, normalize Persian characters in stored slugs, collapse query states, or prescribe redirect targets during this phase.
