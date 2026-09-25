# Phase 41 — Full Commerce E2E

Status: implemented.

## Scope

- Browser-level Admin → catalog → publish → Storefront flow.
- Cart creation and mutation through the Storefront proxy.
- Guest checkout creation and shipping selection.
- Order placement from Checkout.
- Customer account login/session/order visibility.
- Commerce proxy mutation headers/cookies preserved through the standalone Storefront server.
- Explicit local-browser override for constrained environments where the Playwright CDN is unavailable; default CI behavior remains Playwright-pinned Chromium.

## Validation

- Workspace typecheck: pass.
- Production build: pass.
- Integration regression suite: 9/9 pass.
- Browser E2E: pass in installed Chrome via explicit E2E_BROWSER_EXECUTABLE.
- Playwright Chromium download is region-blocked by CDN 403 on this workstation, so no silent fallback was introduced.
