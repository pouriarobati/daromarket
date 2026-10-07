# RUM Release Regression Gate

Status: **Gate mechanism implemented; production policy and field-data acceptance remain owner/environment-gated**

## Purpose

SF-BL-064 turns the existing Storefront RUM dataset into an explicit release-comparison gate without inventing project SLOs.

The gate evaluates the critical Storefront route classes:

- Home
- Category / PLP
- Product / PDP
- Cart
- Checkout

for Mobile and Desktop, across LCP, INP and CLS.

## Command

Run:

`pnpm performance:rum-gate`

Required release selectors:

- `DARO_RUM_GATE_RELEASE`
- `DARO_RUM_GATE_BASELINE_RELEASE`

Optional window:

- `DARO_RUM_GATE_DAYS=1|7|30` (default 7)

## Explicit policy inputs

A gate cannot return PASS until every policy input is configured:

- `DARO_RUM_GATE_MIN_SAMPLES`
- `DARO_RUM_GATE_LCP_P75_MAX_MS`
- `DARO_RUM_GATE_INP_P75_MAX_MS`
- `DARO_RUM_GATE_CLS_P75_MAX`
- `DARO_RUM_GATE_LCP_MAX_REGRESSION_PCT`
- `DARO_RUM_GATE_INP_MAX_REGRESSION_PCT`
- `DARO_RUM_GATE_CLS_MAX_REGRESSION_PCT`

These values are operational policy. The implementation intentionally does not hard-code Web Vitals guidance as Daromarket production SLOs.

## Result semantics

Each route/device/metric comparison returns one of:

- `pass`: minimum samples, absolute budget and baseline-regression limit all pass.
- `fail`: sufficient data exists but the absolute budget and/or permitted regression is exceeded.
- `insufficient_data`: current or baseline sample count/p75 is insufficient. This is never treated as PASS.
- `not_configured`: owner policy is incomplete.

The overall result follows the same fail-closed ordering.

## Enforcement

By default the command is observational and prints JSON.

Set `DARO_RUM_GATE_ENFORCE=true` only in a deployment/release job that has approved policy values:

- configured + all comparisons PASS: exit 0;
- configured + FAIL or insufficient data: non-zero;
- missing policy: non-zero.

This prevents an unconfigured or low-data environment from silently approving a release.

## Release comparison

The result contains current and baseline sample counts and p75 values for every critical route/device/metric tuple plus computed percentage regression. The existing Admin RUM dashboard remains the interactive field-data view by route, device and release.

## Validation and operations

Unit coverage locks three important semantics:

1. low sample count cannot PASS;
2. absolute-budget or release-regression breach FAILs;
3. PASS requires all conditions.

When a gate fails, operators should inspect the RUM dashboard by route/device/release, correlate the change to the release, reproduce the affected flow in lab/staging, and roll back or disable the responsible surface when user impact is material. RUM privacy constraints remain unchanged.

## Remaining production gate

Daromarket still needs approved minimum sample counts, p75 budgets, tolerated release-regression percentages, alert ownership and representative field data. Those are Q-INF-01 / Operations decisions and are not inferred from local development data.
