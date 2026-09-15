# SEO design review

## Canonical SEO / UI contract — Phase 06A.2

**Recovered Requirement:** R01 §6/9/15, WEB-01/03 and PDP-04 emphasize meaningful hierarchy, valuable URLs and visible trustworthy content. **Current Contract:** the [approved rendering/SEO architecture](../architecture/storefront-seo-architecture.md) overrides historical shortcut recommendations. **Current Recommendation:** apply the following page/component acceptance checks to [Home](homepage-spec.md), [PLP](plp-spec.md), [PDP](pdp-spec.md) and [shell](storefront-shell-spec.md).

1. Render one meaningful text H1 and correctly nested section headings. Product/Category paths and breadcrumb/pagination destinations are crawlable anchors in server HTML, including mobile navigation.
2. Render critical Product/category identity, current facts and SEO-important text on the server. Disclosures may collapse content for users but cannot require client-only fetching to make critical content exist.
3. Visible data, metadata and escaped JSON-LD derive from the same request-local current aggregate; no stale offer cache, separate schema fetch, invented review/Offer or fake canonical data. Unresolved consumerPayable means no final-payable Offer.
4. Preserve real route/alias status: valid informational zero-stock pages 200, nonpublic/missing/out-of-range 404 and primary API outage no-store 503. Layout changes do not rename paths or force a 200 branded error.
5. Valid pagination has distinct server content and per-page canonical. Filter/sort URLs use only supported normalized query contracts; default non-equivalent facets self-canonical/noindex, excluded from sitemap; curated indexable landings need existing SEO review. No blanket parent canonical or robots-as-noindex substitution.
6. Health/reviewer/service claims and metadata must correspond to approved supplied facts. Category editorial body, related Products and Homepage curation need actual contracts; do not insert generated copy or frontend-only faceted links.

Later acceptance: inspect initial HTML, canonical/meta/JSON-LD parity, link crawlability, HTTP status, noindex rules and browser Back/query behavior alongside visuals. Legacy redirects/indexability retain Q-SEO-01/02; this phase changes neither SEO architecture nor production URLs.

## Historical Phase 06A review

The original source-comparison gap below is historical; canonical requirements above now establish design direction while preserving its current-runtime observations.

Approved design evidence: **Missing**. No visual conflict is established; implementation requirements below are Confirmed from [SEO/rendering architecture](../architecture/storefront-seo-architecture.md) and [Phase 05 validation](../testing/phase-05-validation.md). Existing-site URL captures are historical discovery evidence, never the final design.

| Review area | Current implementation / constraint to preserve | Design review disposition |
| --- | --- | --- |
| H1 and semantic Product title | PLP category name and PDP title server-rendered as H1 | Target font/placement Unknown; do not replace semantic text with an image |
| Breadcrumbs | Real API-provided links; PDP structured Breadcrumb data from same DTO | Preserve link identity and reading order; approved separator Missing |
| Category copy | CategoryPage currently provides id/name, cards, breadcrumbs, facets, SEO; no editorial category body field | Missing API/content support if actual design requires copy; do not substitute SEO description without policy |
| Product content | Current shortDescription and structured body rendered server-side | Preserve meaningful visible copy; no invented health/product claims |
| Internal linking / category navigation | Root uses `storefront.navigation`; card image/title link to backend path | Keep crawlable links in mobile representations; menu interaction is not a reason to omit destinations |
| Pagination | Real previous/next links; server page/count and SEO canonical | Preserve distinct page identity and invalid-page 404; no client-only infinite scroll replacement without crawlable equivalent |
| Tabs / accordions / mobile hidden content | Current Admin details do not establish a target PDP accordion | If later introduced, meaningful content remains in semantic server HTML and available to users |
| Filters / sort | Current Storefront route accepts only page and selectedSkuId; full filter UI absent | No arbitrary query creation; SEO landing/index policy and backend-supported filters must precede UI |
| Lazy rendering | Ready media dimensions/srcset and prioritized first image; Product facts SSR | Do not defer essential text/links/offer to scroll or JS hydration; prevent image layout shifts |
| Structured data parity | One current ProductPage drives visible facts, metadata and escaped JSON-LD | No separate stale fetch; `consumerPayable=null`, so no fabricated Offer JSON-LD |
| Route status / canonical / aliases | Route resolution and bounded gateway preserve real 404/503/redirect behavior | No branded error screen returned as successful 200; no aesthetic URL rename |
| Staff/private surfaces | Separate Admin authority; architecture requires private/noindex treatment | Do not infer production indexing verification from screenshots; verify ingress/document behavior when implementing/deploying |

Before visual acceptance compare original sources to these requirements; record evidenced contradictions in [design conflicts](design-conflicts.md). Legacy migration mappings and production canonical/indexability decisions remain [Q-SEO-01/02 gates](../requirements/open-questions.md#phase-035-disposition). No SEO architecture, URL policy or runtime source was modified.
