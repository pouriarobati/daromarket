# SEO design review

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
