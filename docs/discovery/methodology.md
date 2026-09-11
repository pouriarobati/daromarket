# Phase 01 evidence and method

Capture date: 2026-09-11. Scope: the public Daromarket site, anonymous requests, and the approved repository constraints. This is representative discovery, not a complete site export, penetration test, analytics audit, or proof of backend implementation.

## Evidence vocabulary

| Label | Meaning |
| --- | --- |
| Confirmed | Explicitly verified from reliable first-party evidence, including the approved ownership decision and supplied phase brief. |
| Observed | Directly measured HTTP behavior or content in a current first-party response. HTML content can include hidden controls; it is not proof of a rendered or successfully executed interaction. |
| Inferred | Strong interpretation of observations, with the supporting evidence stated. |
| Assumption | Necessary working premise lacking adequate evidence. |
| Recommendation | Proposed future behavior, scope, target, or decision; not yet approved. |
| Unknown / Requires Business Confirmation | Insufficient evidence. This describes a gap rather than asserting absence. |
| Blocked / Unavailable | A required source or execution surface was inaccessible, such as approved designs or a connected browser. |

## Method and limits

Read all Phase 00 sources and inspect Git before changes. The baseline was clean at commit `5a0ad32`. The [Phase 01 brief](../../references/external/phase-01-request.original.txt) authorizes discovery only.

Start at robots, sitemap endpoints, and homepage; inspect all 17 linked sitemap files, then explicitly select representative URLs from navigation, sitemap entries, forms, and structured data. Query tests are labeled constructed in their capture plans. Public crawl requests E001–E089 use GET, run sequentially within each batch with a one-second delay, a 25-second timeout, and a 6 MB per-response cap. A small search batch overlapped a finishing capture batch; concurrency never exceeded two requests. A separate, explicitly authorized [temporary-cart session](../../references/current-site/cart-session/README.md) adds nine observations, including three normal product/cart POSTs for add/update/removal. No checkout, order, payment, account, OTP, review or contact form was submitted.

The [capture script](../../scripts/capture-current-site.py) uses the existing Python standard library, not an application stack. It restricts hosts and action URLs, does not persist cookies, and records timestamp, response hash, final status, redirect chain, selected headers, metadata, links, field names, and sanitized structured data. Forms exclude hidden values except observed public search selectors. Full HTML, cookies, authentication values, and full article bodies are not retained. A response hash identifies the inspected bytes; it cannot reconstruct discarded HTML.

Sitemap captures retain direct child location entries, excluding image locations from page counts. Counts include duplicates until explicitly deduplicated. A sitemap-listed URL is not automatically a working page or an approved migration target.

Browser initialization reported **No browser is available**, and a later surface inventory again returned no browsers or apps. Native computer control is disabled. Screenshots, responsive rendering, autocomplete, client-side variant selection and authenticated flows remain unavailable. HTTP inspection independently verified ordinary cart add/quantity/removal, same-session persistence and populated checkout source using an isolated in-memory cookie jar. The cart was emptied and cookies discarded afterward. Empty checkout redirects to cart; populated checkout displays a form. No final UI/UX designs were supplied.

The web reader successfully opened the homepage but could not open robots/sitemap endpoints; direct HTTP capture subsequently succeeded. A Windows console encoding error interrupted the initial batch after E004 was saved; capture resumed without overwriting those records. Later parser enhancements added table/display-value extraction starting with E042, and safe hidden search fields starting with E074. Missing fields in earlier captures do not establish feature absence.

## How to read the evidence

Use [URL inventory](url-inventory.md) and the [reference index](../../references/current-site/README.md). IDs E001 onward identify timestamped local JSON captures. Every ID includes its source URL and discovery provenance. The inventory separates requested URL, normalized URL, final response, and initial redirect status. Normalization is for inventory comparison only; it is not a migration policy.

Product/category counts and prices are point-in-time observations. No sales volume, stock accuracy, actual index coverage, historical traffic, or working payment provider is established by these pages. Editorial and product health claims were inventoried as content fields, not medically evaluated or endorsed.
