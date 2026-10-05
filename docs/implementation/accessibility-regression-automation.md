# SF-BL-043 — Accessibility Regression Automation

Status: Implemented.

## Scope

This slice adds a dedicated accessibility regression command and strengthens the existing Storefront E2E flow with focused checks for critical purchase surfaces.

The dedicated command is:

`pnpm accessibility:check`

It executes the production-CSS browser accessibility matrix and is wired into the repository `check` pipeline without removing the existing full E2E gate.

## Automated coverage

The browser accessibility matrix verifies:

- accessible names, labels and descriptions;
- fieldset/group semantics and live status/error roles;
- deterministic keyboard Tab order;
- keyboard activation for checkbox, radio and select controls;
- visible focus treatment with a minimum 3px outline in the shared primitives;
- text contrast of at least 4.5:1 for the exercised controls/states;
- control-boundary contrast;
- reduced-motion behavior;
- forced-colors focus visibility;
- 44px minimum interactive targets;
- RTL rendering;
- responsive overflow/reflow from compact mobile through wide desktop;
- 200% text/spacing reflow.

The existing commerce E2E harness also contains critical-page assertions for PDP, Cart and Checkout shipping/review states. Those assertions reject unnamed visible interactive controls, duplicate IDs, images without `alt`, missing/duplicate main landmarks, missing/duplicate H1 headings and non-visible focus outlines.

## Browser execution

The E2E runner now accepts an explicit local browser channel:

- `--channel=chrome`
- `--channel=msedge`

Pinned Playwright Chromium remains the default CI behavior. The channel option exists for local environments where the Playwright browser CDN is unavailable.

For Windows/local test execution, test-mode Storefront launch explicitly uses the existing `next start` path instead of depending on standalone symlink packaging. Production/development deployment behavior remains unchanged.

## CI ownership

The repository `check` pipeline retains both:

- the pre-existing `test:e2e` gate;
- the new `accessibility:check` gate.

Accessibility automation supplements, and does not replace, manual assistive-technology, physical-device and human visual review.

## Validation

Validated on the pinned Node 24.21.0 / pnpm 12.3.4 toolchain:

- `pnpm accessibility:check -- --channel=chrome`: PASS;
- 14 responsive browser viewports: PASS;
- minimum measured resting text contrast: 4.87:1;
- repository lint/import/boundary validation: PASS;
- `git diff --check`: PASS.

The broader full-commerce E2E remains independently affected by the previously documented test-environment MFA challenge-verification 500. That existing failure happens before Storefront critical-flow assertions and is not hidden or removed by this slice.
