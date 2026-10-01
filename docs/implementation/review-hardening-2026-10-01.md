# Repository review remediation — 2026-10-01

The owner authorized implementation of the preceding repository review, merge and push, followed by an agent/status documentation update. This is an incremental remediation, not a new commerce platform, live payment integration or production launch authorization.

## Changes

- The Storefront gateway derives the client network from the socket and explicitly trusted ingress CIDRs, discarding spoofed forwarding information beyond the nearest untrusted hop. Browser proxy requests and SSR reads preserve that identity to the API. API trust remains explicit. Cookie headers remain separate; upstream requests have bounded timeout and request cancellation.
- OTP issuance takes a transaction-scoped advisory lock derived from the mobile HMAC before checking cooldown/hourly limits. No raw mobile is used as a lock or telemetry label.
- `OfferView.cartEligible` and `cartIssues` express current one-unit cart eligibility independently of `purchasable=false`, which still denotes absence of a final payable quote. The obsolete `checkout.not_enabled` issue becomes `checkout.quote_required`. Cart writes and cart refresh reject products without approved sale eligibility, so UI disablement is backed by server enforcement. This does not define or approve the production sale policy.
- Server rendering is the default in every environment. Explicit local client rendering remains available; production cannot select it. Indexability is separately configurable, with noindex response headers and disallow robots for staging. A production-mode staging deployment must explicitly set `DARO_STOREFRONT_INDEXABLE=false`.
- Homepage banner/landing/collection media uses responsive width candidates and reserves intrinsic dimensions. Only the first image/product in the first eligible section is prioritized; later sections stay lazy. ProductCard's existing price/stock presentation contract remains intact.
- Facets return at most 100 entries, preserve the active selection (including zero-count selections), and expose `truncated`. The UI explains partial coverage. Navigation returns at most 250 categories and 250 brands with an explicit truncation flag instead of failing with 503. This is bounded degradation, not a new full facet-pagination API.
- Simultaneous readiness probes share in-flight work; completed successes/failures are never cached. SQL duration and fixed-label commerce/search outcome counters extend existing OTLP instrumentation. Session locking/expiry semantics are preserved: current small-fixture timing is not evidence for changing revocation correctness or production-scale capacity.
- Admin draft/history preview can hydrate actual Storefront content through the existing protected preview endpoint. Its mobile/desktop content preview identifies empty sections, unavailable cart offers and missing banner destinations. It is explicitly not a pixel-identical Storefront renderer or a universal URL crawler.
- Checkout errors are visible after initial load, with explicit reload/retry controls. Order retry uses the same idempotency key for the same mounted checkout version/fingerprint. It is not persisted across tabs or browser restarts; durable post-disconnect guest-order recovery remains separate work.
- HTTP contract validation/response normalization and reusable Admin form components move into focused modules while existing exports remain available. The Storefront test configuration includes Next's supported ambient declarations and generates route types; no declaration suppression or dependency upgrade is used.

## Deployment requirements

Use the gateway entrypoint from `scripts/foundation/serve-storefront.mjs`. The Next renderer binds loopback on its internal port and must never be exposed directly. The production Docker image includes the gateway's network resolver and single-flight helper.

1. Set `DARO_STOREFRONT_TRUST_PROXY_CIDRS` to only the actual ingress proxy networks. Empty means incoming forwarding headers are ignored. Do not trust arbitrary clients or all addresses.
2. Set API `DARO_TRUST_PROXY_CIDRS` to only the actual Storefront gateway/approved proxy networks. Loopback CIDRs are configured only by local/test tooling; determine real deployment values from the actual topology.
3. Ingress must overwrite/append forwarding information from its real socket peer. Restrict renderer/backend network exposure. Test two independent client addresses and a forged `X-Forwarded-For` before release.
4. Staging uses server rendering, `DARO_STOREFRONT_INDEXABLE=false`, and its own access controls. `noindex` is not authentication. Keep current production indexability explicit during cutover.

## Measurement and product follow-through

`db.query.duration` measures query latency without SQL or bound values. `commerce.stage.requests` labels only an allowlisted stage and status class. `commerce.search.responses` labels only `results`, `no_results` or `empty`. No user/session/product identifiers, queries, mobile numbers or addresses enter these new metrics. They count requests, including retries; differences between stages are not a proven user abandonment rate. Real funnel attribution and retention/consent decisions need a separately agreed measurement contract.

Shipping cost/ETA already comes from the Shipping quote and remains visible before order placement. Approved returns/service/legal content, live PSP integration, real staging measurements, production-scale catalog/load tests, real-device/CWV measurements, and human visual approval require owner/environment evidence. An asynchronous request for those inputs was made; missing evidence must not be invented. The eight entries in the [launch blocker registry](../deployment/launch-blockers.json) remain open.

## Validation

Validation results and final commit references are recorded after the checks and requested merge/push. Earlier review measurements and historical phase PASS labels are not a substitute for validation of this change.
