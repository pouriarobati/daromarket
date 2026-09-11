# Current information architecture

**Observed:** [E004](../../references/current-site/captures/E004.json)/[E074](../../references/current-site/captures/E074.json) expose general catalog, supplement, cosmetic/hygiene, mother/child, sports supplement, audience, brand, article, and utility entry points. Full expanded-menu interaction is **Unavailable** without a connected browser; HTML links are evidence of destinations, not desktop hover or mobile drawer behavior.

```mermaid
flowchart TD
    home["Homepage"] --> shop["All products"]
    home --> categories["Category navigation"]
    home --> brands["Brand shortcuts"]
    home --> editorial["Articles"]
    home --> utilities["Customer utilities"]
    categories --> supplements["Supplements"]
    categories --> cosmetics["Cosmetics and hygiene"]
    categories --> family["Mother and child"]
    categories --> sports["Sports supplements"]
    supplements --> audience["Audience and need"]
    sports --> protein["Protein"]
    protein --> whey["Whey protein"]
    shop --> product["Product detail"]
    audience --> product
    cosmetics --> product
    family --> product
    whey --> product
    brands --> product
    editorial --> product
    utilities --> cart["Cart"]
    utilities --> account["Account and orders"]
    utilities --> support["Contact and help"]
```

Solid links summarize observed anchor relationships at page-type level, not a complete navigation tree or a new design. Evidence: homepage, category pages E032–E036/E059, product breadcrumbs E052–E058, and editorial links E050/E051.

## Hierarchy and contextual relationships

- **Observed:** category paths encode multiple levels. The cosmetic product E056 has breadcrumb categories cosmetics/hygiene → skin/hair care → face/body → anti-acne, before the product. Sports protein E054/E059 has three category levels before the product.
- **Observed:** E053 belongs to both iron and iron-deficiency categories; E055 lists several categories/taxonomy memberships. Breadcrumb selection shows one trail, while product metadata can link to several categories. **Inferred:** a single-parent product model would lose current associations.
- **Observed:** audience shortcuts coexist with ingredient/need/product-type categories. E079's general-supplement-labeled shortcut resolves to a sports-supplement-named listing with 22 results. This is a navigation labeling discrepancy, not a broken route.
- **Observed:** brand tiles link to `/brand/{slug}/`; product titles include brand names, but sampled PDPs do not consistently expose a dedicated brand field.
- **Observed:** related-product blocks are present on sampled PDPs. The selection algorithm, merchandising overrides, and personalization are **Unknown**.
- **Observed:** E050/E051 include article-to-commerce links, so editorial content participates in product discovery.
- **Observed:** footer links include shop, contact, account, and order history. Some About/FAQ/blog/account-detail labels appear as empty/current-page anchors or non-link text in extracts; they are not all verified routes.

## Inconsistencies and discovery limits

Two blog landings (`/blog-post/`, `/blog/`) and a separately indexable old homepage (`/برگه-اصلی/`) coexist. E045 exposes a more extensive category navigation than the current homepage extract. Do not merge or retire them without traffic and content mapping.

The page sitemap includes support, certificates, a test page, and legacy landings that were not prominent in the sampled current homepage links. Classify them as **difficult to discover in this sample**, not proven orphans: inbound links across the entire site were not crawled. E077 is a sitemap-listed article-category 404; E089 is a functioning article-category archive.

No navigation redesign, menu layout, or future Admin information architecture has been approved.
