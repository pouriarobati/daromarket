# Search current state

Evidence: [E074](../../references/current-site/captures/E074.json) for the actual public search form, E065–E071 for generic search, E080–E086 for product search, [E087](../../references/current-site/captures/E087.json)/[E088](../../references/current-site/captures/E088.json) for sort/pagination. All requests were anonymous GETs.

## Entry points and distinct modes

**Observed:** the header search form targets `/` with `s` plus hidden `post_type=product`. Its placeholder promises product search. Homepage WebSite structured data advertises a generic `/?s={search_term_string}` target without that selector. These modes differ: generic results include products and articles; product mode returns a PLP.

| Product-form test | Observed result | Evidence |
| --- | --- | --- |
| `ویتامین` | 1–12 of 634 products | E080 |
| `ويتامين` (Arabic ي) | Same displayed count and first-page product ordering as Persian form | E081 |
| `کلسیم` | 1–12 of 183 products | E082 |
| `كلسیم` (Arabic ك) | Same displayed count and first-page product ordering as Persian form | E083 |
| `کلسیمم` (single added character) | No products found | E084 |
| `دارومارکتناموجودzzq987` | No products found | E085 |
| Empty `s`, `post_type=product` | 1–12 of 1,754 products | E086 |

**Observed:** sampled character variants produce equivalent visible results without a redirect. **Inferred:** some normalization/collation exists; implementation location and technology are unknown. One failed typo does not establish universal absence of typo handling.

**Observed:** generic search `/?s=ویتامین` includes five product destinations among ten main result headings, interleaved with articles. Generic `کلسیم` similarly mixes article/product entries. Generic character pairs matched their first-page headings, typo/impossible queries yielded a no-results message, and empty generic search returned recent articles. Generic and product empty states must not be conflated.

## Results, filters, sorting, pagination

Product results expose listing controls including price/stock, sort, view/page-size, and linked pagination. E087 follows the exposed sort URL `/shop/?s=...&post_type=product&orderby=price`; E088 follows `/page/2/?s=...&post_type=product`. These keep the query while varying result state. Exact ranking, complete result equivalence, facet precision, and combinations beyond sampled listing tests are unknown.

All sampled search modes are noindex/follow with no canonical tag captured. No autocomplete or suggestion dropdown was executed; those are **Blocked / Unavailable**, not confirmed absent. Empty submission through the UI may be prevented by the required field even though direct empty-query URLs return results.

**Recommendation:** preserve Persian/Arabic equivalence, make result entity types explicit, retain query state through sort/filter/pagination, and define no-results behavior. Whether to add typo tolerance or unified content search requires approved scope; no search engine is selected.
