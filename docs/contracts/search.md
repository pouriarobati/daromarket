# Persian Search Projection and Storefront consistency

Trace SEARCH-001/002/003/004, DISC-001, SEO-DATA-001; Decision D03-10 and approved [search architecture](../architecture/search-cache-jobs.md). PostgreSQL retrieval is a derived index, not the record of price, availability or publication. No external cluster, Redis or unapproved asynchronous ordinary indexing path is introduced.

## Document and normalization contract

SearchDocument key is `(generationId, resourceKind, resourceId)`. ResourceKind is product or content; product queries never mix article hits. Fields: routeId, titleNormalized, termsNormalized, termsAlternate, simple-config tsvector, visible and a bounded typed sourceRevisionVector containing Product/SKU structure, Brand, Category structure, Attributes and Content/SEO revisions as applicable. Product terms contain title, approved aliases, enabled SKU labels/options and globally unique public SKU codes, active brand/category names and filterable typed attribute display values. Do not index private drafts, internal SKU notes, customer/Order/Payment data or unreviewed health prose. Numeric facts remain typed relational filters. Source data remains intact; only derived copies normalize.

Normalizer `fa-search-v1` is deterministic and versioned: validate Unicode/control limits -> NFC -> map Arabic ي U+064A to Persian ی U+06CC and ك U+0643 to ک U+06A9 -> map Persian/Arabic decimal digits to ASCII -> lowercase ASCII A-Z -> collapse Unicode whitespace to ASCII space and trim. Keep ZWNJ U+200C in the primary normalized form; additionally emit a whitespace-equivalent alternate form for token matching. Index/query both forms symmetrically and deduplicate resource IDs. Preserve diacritics/tatweel/other letters in v1; no blanket character stripping, NFKC, transliteration, English stemming or automatic spelling replacement. Invalid control/bidi injection is rejected or excluded by a defined input validator, not silently transformed into an identifier. Do not use this function for route, barcode, phone or external reference identity.

Technical basis: [Unicode normalization](https://www.unicode.org/reports/tr15/); compatibility folding may erase distinctions, so NFC is the baseline and approved Persian equivalences are explicit.

| Input pair / case | Primary expected form / expected behavior |
| --- | --- |
| `ويتامين` and `ویتامین` | both `ویتامین` |
| `كپسول` and `کپسول` | both `کپسول` |
| `۱۲٣` and `123` | both `123` |
| `  Vitamin   D ` and `vitamin d` | both `vitamin d` |
| `می‌رود` and `می رود` | primary ZWNJ preserved for first; alternate both `می رود`; equivalent retrieval by alternate, original display retained |
| `می‌رود` and `میرود` | no automatic joined-form equivalence in v1; evaluate corpus before adding it |
| `آ` and `ا` | remain different; no aggressive vowel folding |
| combining `ا` + U+0653 and precomposed `آ` | NFC-equivalent |
| `é` and `e` | remain different; no diacritic stripping |
| empty/whitespace-only | normalized empty; explicit empty-query response, no fabricated search matches |
| invalid control or oversized input | ValidationError, safe original query omitted from logs |

These are normalizer test strings, not mock catalog fixtures or measured search quality. Acceptance corpus must also cover approved real SKU code/variant labels, no-match and typo expectations; suggestion scope remains SEARCH-004 gated.

## Search-time Persian spelling equivalence (0075)

The persisted projection normalizer remains **fa-search-v1**: this patch does not
rewrite source names, SKU codes, search generation IDs or stored search documents.
Search Product IDs and Product/Category/Brand suggestions apply the **same read-time
folding** on the user query and the searched fields. The search match key considers
`آ/ا/أ/إ/ٱ` equivalent, normalizes Arabic `ي/ك/ى`, Persian/Arabic digits,
and removes the listed Arabic vowel marks/tatweel. The original normalized query
is retained in the public response; source labels and canonical paths are unchanged.

The read path evaluates folded prefix/title matches and a folded simple-text search
vector for products; Category and Brand names use the same folded prefix and trigram
matching. Migration 0075 adds matching PostgreSQL expression indexes. The two
SQL translation tables (query and index definitions) must remain byte-for-byte
identical. This is a bounded compatibility bridge for the existing active generation,
not an in-place projection rewrite or permission to normalize identifiers. A future
`fa-search-v2` projection must use the documented inactive-generation rebuild,
catch-up and atomic cutover before switching storage normalization.

This equivalence deliberately raises recall for ambiguous spellings. Search-quality
evaluation must check precision and latency as the catalog grows; do not assume
spellings with different semantics are always interchangeable. Operational
autocomplete remains independently disableable by its existing kill switch.

## Projection transaction and freshness

| Source change | Active projection action | Allowed committed lag / breach |
| --- | --- | --- |
| Publish / unpublish / archive Product | create/update or tombstone document in source transaction | zero; rollback mutation if projection fails |
| Product title/options/attributes/eligibility | regenerate affected document with revision vector in same transaction | zero; missing/mismatched vector is integrity incident |
| Category move/name/state; Brand name/state | recompute all affected published product documents in same transaction | zero; large fan-out rejected for reviewed maintenance, no partial publish |
| Attribute/value label or definition retirement | refresh affected documents under reference locks | zero; stale old labels cannot be accepted as complete |
| Content publication/title/visibility | same transaction for content index only | zero; never mix with product endpoint |
| SEO route | same transaction updates route reference | zero; canonical and link remain one view |
| Price/stock/time-effective eligibility | no authoritative numeric stock/price in index; hydrate owner tables at evaluatedAt | zero stale commercial acceptance; query filters/counts/sort use current owner facts |

Technical bounded ordinary fan-out limit: 500 affected documents per transaction is a **Recommendation to validate before Phase 04 freeze**, not an accepted performance claim. Until a measured limit is approved, large fan-out implementation is gated; never split one visible source change into independently committed stale projections. A preflight impact read is advisory; the command rechecks under guards. If the active projection is found inconsistent, fail affected search/list query with safe ServiceUnavailable or use the same authoritative query without retrieval projection where semantically complete; never silently serve stale matches/counts. Alert on any committed revision mismatch, visibility leakage or ordinary projection failure. Count and log resource IDs/revisions, not customer search strings.

## Inactive rebuild and safe cutover

Create inactive generation for a new normalizer/schema; build from a consistent snapshot. Ordinary writers take the shared search_control row lock **before source mutation**, update the active generation synchronously and upsert dirty resource keys for the building generation in that same transaction. Catch-up rereads latest owner state and source vectors; coalescing works by resource under lock, not by assuming sequence/UUID commit order. Deletions/visibility changes create tombstones/dirty keys too.

Each dirty-key upsert increments its own `changeVersion`, including taxonomy/brand updates that leave Product.version unchanged. Catch-up reads a marker/version, obtains necessary source guards in the common lock order, builds the latest document, and deletes the marker only with a conditional match on the observed changeVersion in the same transaction as the inactive projection write. A concurrent newer marker survives; a stale worker cannot erase newer work. Catch-up never locks a dirty row first and then inverts owner lock order. This prevents both lost changes and incorrect use of one domain's revision as another domain's watermark.

Cutover obtains an exclusive search_control lock with a bounded timeout, blocking new source writers briefly; drain dirty keys, validate completeness/revision vectors and compare required corpus, then atomically switch activeGenerationId. If work cannot finish within the validated transaction budget, abort and continue serving the still-current old generation. Do not activate with even one unprocessed dirty key. Retain old generation for rollback while writers keep new active current; rollback to an old generation requires catch-up/revalidation, not a stale pointer flip.

Rebuild jobs may lag because the inactive generation is not served. Proposed operational monitor: catch-up age warning at 60 seconds and investigation at 300 seconds while building; this is an engineering recommendation, not a public freshness SLA. Cutover lag allowance is always zero. Failures retry through Outbox/job discipline, dead-letter on bounded exhaustion, expose generation/dirty-count/oldest-age/revision mismatch/cutover duration and operator recovery. Ordinary projection changes do not rely on these events/jobs for visibility.

## Retrieval, hydration and API

Use explicit product/content queries, bounded normalized input (200 Unicode code points), deterministic rank plus ID tie-break, and approved pg_trgm/simple tsvector retrieval. Exact weights/typo tolerance require a relevance corpus; no unmeasured relevance guarantee. Empty query returns `{queryState:"empty",items:[],total:0}` with approved recovery links, not all products. Nonempty no-match returns queryState=no_results. Product listing without a search query remains a separate browse operation.

Compose candidate IDs with authoritative Product/SKU/Pricing/Inventory/Category predicates in one primary snapshot **before** commercial filtering, sorting, count and page limit. Do not take a page of candidates then drop unavailable entries; that produces wrong totals and sparse pages. A product price sort has an explicit valid offer selection (minimum eligible SKU selling amount in the approved unit), and no price sorts after priced items; purchase eligibility still evaluates the chosen SKU. Product-publish-v1 allows published out-of-stock/informational Products. Price sorting uses minimum current enabled-SKU base/sellable IRR amount, regardless of positive stock; absent price sorts last. Hydrate saleEligibilityStatus and taxStatus too; neither index text nor a cached offer may authorize sale. Base-price PLP/PDP has consumerPayable=null until Tax policy is enabled; omit final-price Offer JSON-LD then. Return cards/PDP/media/metadata/JSON-LD from one composed DTO; Storefront calls API, never database. [Storefront API](../api/storefront/catalog.md).
