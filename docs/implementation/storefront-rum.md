# SF-BL-038 — Real User Monitoring (RUM)

Status: Implemented.

## Scope

This slice adds privacy-bounded first-party Real User Monitoring for the Storefront. It records Core Web Vitals and Navigation Timing with only approved low-cardinality operational dimensions.

Collected metrics:

- LCP, INP and CLS through Next.js Web Vitals reporting.
- Navigation TTFB.
- DOM Interactive.
- Load Complete when the browser exposes a completed navigation timing entry.

Approved dimensions:

- route class, never the raw path or query string;
- device class: mobile, tablet or desktop;
- normalized navigation type;
- bounded release identifier;
- opaque analytics session identifier.

## Privacy boundary

The collector does not send raw URLs, search text, product/health intent, form values, customer identifiers, contact data or arbitrary client properties. Route classification is intentionally bounded to known Storefront route families. Release values are limited to `[A-Za-z0-9._-]{1,64}`.

## Delivery and persistence

The Storefront batches samples and submits them to `storefront.rum.events`. Queues are bounded, retry failures preserve only a limited in-memory backlog, and hidden/pagehide transitions use `sendBeacon` when available.

Migration `0039_storefront_rum.js` adds `storefront_rum_sample` with database constraints for metric, value, rating, route/device/navigation dimensions and release. Duplicate sample IDs are idempotently ignored. Runtime permissions are limited to the approved RUM table operations required by ingestion/reporting.

## Reporting

Admin exposes a Real User Monitoring dashboard backed by `admin.reporting.rum` with:

- 1, 7 and 30 day windows;
- route class filter;
- device class filter;
- release filter;
- p75 summaries for every metric;
- Good-rate percentage for LCP/INP/CLS;
- route/device/release Core Web Vitals breakdown.

No external traffic, ranking or synthetic performance data is fabricated.

## Release correlation

The Storefront release dimension comes from the validated server configuration. Local development falls back to `local`; production deployment should set the bounded release identifier to the deployed build/revision so RUM regressions can be correlated with releases.

## Validation

Validated on the repository-pinned Node 24.21.0 / pnpm 12.3.4 toolchain:

- contract generation/check: PASS;
- API typecheck/lint/test: PASS, 44/44 tests;
- Storefront typecheck/lint/test: PASS, 77/77 tests including RUM route/device/navigation/release boundaries;
- Admin typecheck/lint/test: PASS, 9/9 tests;
- `git diff --check`: PASS.

This implementation adds the measurement boundary only. It does not by itself define SLOs, alert thresholds, production retention policy or an external monitoring provider.
