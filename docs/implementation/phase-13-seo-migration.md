# Phase 13 SEO Migration / Redirect Map Preparation

Status: **Complete (PASS) for the evidence-bound migration-preparation subset.**

## Scope boundary

Phase 13 prepares URL continuity without inventing final production redirects that remain blocked by Q-SEO-01/Q-SEO-02. Public discovery identifies candidate URL value and intent, but traffic, backlink, conversion and approved legacy/content identity evidence are still unavailable.

The phase therefore separates:

- executable mappings whose equivalence is already proven;
- path/host continuity requirements that belong to deployment ingress/framework configuration;
- legacy Product/Category/Brand identities that should preserve paths when source identities are imported;
- unresolved Search/shop/content/utility mappings that must remain deferred;
- quarantine candidates that must not be silently promoted into the new index.

Every one of the 89 preserved Phase 01 URL inventory rows is represented in the machine-readable redirect disposition register.

## Executable redirect

`/sitemap_index.xml` now returns a permanent 308 directly to `/sitemap.xml`. This is the only application redirect activated in Phase 13 because both endpoints represent the same sitemap-index function and the old endpoint is explicitly observed in robots/sitemap evidence.

## Redirect register

`docs/seo/phase-13-redirect-map.csv` is generated from `references/current-site/url-inventory.csv` by `scripts/generate-phase13-redirect-map.py`.

The register retains evidence ID, requested URL/path/query, classification, observed status/final URL, disposition, proposed target/status where justified, decision state and rationale.

Current disposition totals:

- 23 functional Search/shop mappings deferred;
- 17 legacy leaf sitemap retirements deferred to cutover review;
- 17 Product/Category/Brand paths require source identity mapping and should otherwise preserve their legacy path;
- 11 content/landing mappings remain blocked by SEO/content review;
- 7 utility/account/checkout mappings wait for executable target runtime;
- 4 exact endpoints/paths are preserved;
- 3 observed host/scheme redirects are deployment-ingress requirements;
- 2 observed trailing-slash redirects are continuity requirements to verify at cutover;
- 2 Product variant query states require variant identity mapping;
- 1 executable permanent sitemap-index alias;
- 1 public test page quarantine candidate;
- 1 sampled sitemap-listed 404 quarantine/review candidate.

These are dispositions, not a claim that all deferred URLs have equal SEO value.

## Cutover policy

Production migration must use direct server-side permanent redirects (301 or 308) only when an old and new URL are actually equivalent. Redirect chains and unrelated many-to-one redirects are prohibited.

Observed HTTP/www host variants must converge directly on HTTPS non-www at ingress. The sampled no-trailing-slash Shop/Product redirects are continuity requirements, but broader slash behavior must be verified against the final ingress/framework configuration before launch.

Product, Category and Brand legacy paths should be claimed directly by the imported owner whenever identity is unchanged. The existing route registry and slug-history redirect model remain the authority for later approved owner-specific changes.

Search/query states are not blindly rewritten. Old generic Search mixed content, while the current `/search` is product-only; variant query intent also has no executable multi-variant contract yet.

Content, legacy Home/blog, support, utilities and commerce/account routes remain deferred until target runtime and content/value decisions exist. The sampled public test page is quarantined rather than preserved as approved content.

## External guidance alignment

Current Google Search Central migration guidance recommends a URL mapping, direct permanent server-side 301/308 redirects to relevant destinations, avoidance of redirect chains, keeping redirects for at least about one year, and submitting the new sitemap during migration. Phase 13 encodes those rules but does not perform Search Console or production cutover actions.

## Explicit exclusions

- final retirement/redirect decisions for URLs blocked by Q-SEO-01/Q-SEO-02;
- traffic/backlink/value scoring without Search Console/analytics/export evidence;
- bulk import of legacy Product/Category/Brand mappings before source identity export;
- Content migration or article redirects before Content runtime/governance;
- generic Search-to-product-Search redirect assumptions;
- Cart/Checkout/Account target redirects before those runtimes exist;
- production ingress, DNS, CDN or Search Console changes;
- legacy media-path migration;
- redirect activation from the CSV itself.

## Validation summary

The generator deterministically covers all 89 preserved inventory rows and the validator compares each row back to its original normalized URL/evidence ID. Only the observed-equivalent sitemap-index alias is executable in application code.

Production Storefront build and Chrome Shell browser evidence verify `/sitemap_index.xml` returns one-hop 308 to the absolute canonical `/sitemap.xml`, with no-store response behavior. Existing sitemap and Storefront regressions remain green.

See [Phase 13 validation](../testing/phase-13-validation.md).
