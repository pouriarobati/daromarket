# Phase 06F validation

Date: 2026-09-22. Baseline: `8687259`. Branch: `phase/06f-pdp`.

## Result

**PASS for the current informational one-SKU PDP scope.** This acceptance does not claim Cart, quantity, checkout, final consumer payable, operational variants, interactive zoom/gallery, related Products, verified trust modules or structured governed health content.

## Reproduction

```text
pnpm --filter @daromarket/storefront lint
pnpm --filter @daromarket/storefront typecheck
pnpm --filter @daromarket/storefront test
pnpm --filter @daromarket/storefront build
node scripts/foundation/test-storefront-shell.mjs --channel=chrome
node scripts/foundation/test-storefront-product-discovery.mjs --channel=chrome
node scripts/foundation/boundaries.mjs
pnpm audit
python scripts/validate-phase06f.py
git diff --check
```

Scoped Prettier applies only to Phase 06F changed files. Runtime evidence is ignored under `test-results/phase-06f`.

## Automated evidence

- Storefront typecheck / generated route types: PASS.
- Storefront Node tests: **29 PASS**, including six dedicated PDP cases.
- Storefront production build: PASS on Next.js 16.3.5.
- Production shell/PDP browser harness: PASS on Chrome 153.0.8010.48.
- Dedicated PDP evidence covers 320/390/768/1023/1024/1280 widths plus 320px at 200% text/increased spacing.
- Existing Phase 06D Product Discovery regression: PASS, nine viewports, minimum rendered ProductCard text contrast 7.58:1.
- Pre-06F real integration baseline: **7 PASS** against PostgreSQL 18/S3/Sharp/worker/current commerce behavior; 06F changes no backend owner.
- Dependency audit: no known vulnerabilities.
- Workspace/import/environment boundaries: PASS.

The production browser path verifies exact Toman presentation, no public IRR, zero-stock availability, existing body, purchase-disabled copy, no purchase controls, Product canonical and JSON-LD parity. It also retains real 404/503/redirect/query-policy checks through the production gateway.

## Commercial/data-state checks

Dedicated Node cases verify missing/invalid selling with independent availability, valid comparison only when selling itself is sellable and comparison is strictly greater, safe media with credential-bearing/relative malformed-media fallback, optional Brand/body preservation, and rejection of blank essential identity or unsupported SKU shape.

The same central money boundary used by ProductCard is reused. There is no binary floating-point money arithmetic, PDP-specific rounding policy or local payable calculation.

## Accessibility / responsive / SEO

The Product page has one H1. Gallery has a named region and missing media exposes a text alternative. No nested purchase interaction or dead control is introduced. Body headings/lists remain semantic server HTML.

At 1023px the core is one column; at 1024px it becomes two columns. All six targeted widths have no horizontal overflow and square media geometry. At 320px with 200% root text and increased letter/word spacing, the page remains one column without horizontal overflow and large exact Toman values wrap safely.

The canonical link remains the backend Product canonical. JSON-LD bytes are generated from the same request-local DTO and remain parity-checked. Existing 404, alias redirect and no-store/noindex 503 behavior are unchanged.

## Environment / repository limits

Repository-wide `pnpm format:check` still reports the previously documented 12 baseline files; none is a 06F modification. Historical migrations are not reformatted merely to make an unrelated broad gate green.

The Playwright-pinned local Chromium binary remains unavailable because the official CDN returned HTTP 403 with a regional availability restriction during the documented install attempt. Therefore root pinned local E2E is not claimed as PASS. Targeted production browser checks use installed Chrome and pass.

Manual screen-reader, physical-device, cross-engine, 400% zoom and human pixel-baseline approval were not performed.
