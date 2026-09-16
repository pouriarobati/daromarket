# Phase 06B validation

Date: 2026-09-15. **Phase 06B: PASS. Phase 06C foundation readiness: PASS.** Scope is the brief's Tier 2 targeted UI foundation validation, not a full platform/release or WCAG certification. Authority: [preserved brief](../implementation/phase-06b-request.original.txt). Baseline: clean `dec7fb25a369bf0464c07dac1e5aedc1d3129cc1`, branch `phase/06b-design-system`. No commit, remote change or deployment.

## Evidence and reproduction

[Checkpoint](phase-06b-checkpoint.json) records the baseline, exact dependency/brief hashes, tool versions and actual browser measurements. [Implementation](../implementation/phase-06b-ui-foundation.md) maps source files, APIs, current versus legacy styling and limitations.

Run with the existing pinned Node 24.21.0/pnpm 12.3.4 on PATH; no install is needed for this initialized workspace:

```text
pnpm --filter @daromarket/storefront lint
pnpm --filter @daromarket/storefront typecheck
pnpm --filter @daromarket/storefront test
pnpm --filter @daromarket/storefront build
node scripts/foundation/test-storefront-ui.mjs --channel=chrome
node scripts/foundation/boundaries.mjs
python scripts/validate-phase06b.py
git diff --check
git diff --name-only -- package.json pnpm-lock.yaml pnpm-workspace.yaml apps/*/package.json packages/*/package.json
git status --short
```

Scoped Prettier formatting/check was also executed on the changed Storefront source/configuration and browser harness, using the existing 3.9.6 package. Windows used `pnpm.cmd` and the already-installed `.tools/node-v24.21.0-win-x64` / `.tools/manager/node_modules/.bin` PATH entries. No bootstrap/install was run.

| Evidence ID | Executed result |
| --- | --- |
| E1 | Affected Storefront ESLint and strict TypeScript passed. Production TSX include now checks all new primitives; no skipLibCheck/peer suppression |
| E2 | Storefront Node tests: **5 passed, 0 failed, 0 skipped**; original technical render plus Button, field relationships, feedback/bidi and exact IRR/zero-stock/category-link preservation |
| E3 | Next 16.3.5 production build passed with current routes `/`, `/_not-found`, `/[...segments]`, `/foundation`; no demo or feature route added |
| E4 | [Root-owned component browser harness](../../scripts/foundation/test-storefront-ui.mjs): Playwright **1.63.0**, installed Chrome **153.0.8010.36**, headless, local SSR test fixture and **built production CSS**; all checks passed, no page errors |
| E5 | Workspace boundary checker passed: declared imports, ownership, exact pins and configuration boundaries |
| E6 | Dedicated Phase 06B offline validator passed: preserved baseline/source/filter/brief/dependency checks, recovered-source fidelity, documentation links/anchors, exact 27 palette tokens, no local raw colors/client boundaries; `git diff --check` passed |
| E7 | Git status/diff and manifest/lockfile inspection: only documented foundation/test/documentation paths; no dependency/runtime owner changes; scoped Prettier check passed |

The native pinned Playwright Chromium binary was not locally installed; the explicitly selected existing Chrome channel avoided a font/browser/dependency download and is recorded rather than represented as the historical pinned Chromium run. Remove `--channel=chrome` on environments with Playwright's matching Chromium already installed. The harness fails on missing browser/build/compiled fixture; it never silently skips.

Windows sandbox initially blocked Node test workers, Next TypeScript workers and Chrome launch with `spawn EPERM`. The same scoped commands passed after approved execution outside the sandbox. No application workaround or test suppression was introduced. An incomplete test DTO was corrected to satisfy the actual generated contract. The forced-colors test was corrected to use keyboard navigation, because a programmatic focus after mouse use does not guarantee `:focus-visible`. Boundary validation caught the initial app-local browser harness; it was moved to existing root tooling ownership without changing dependency declarations or checker policy.

### Browser coverage and captures

E4 measured 320×800, 390×844, 767×900, 768×1024, 844×390, 1023×900, 1024×900, 1279×900, 1280×900 and 1440×900. All had no horizontal page overflow, expected 1/1.5/2rem gutters, 80rem maximum including gutters, canonical grid fallback/counts, 28/32px heading size at the default root and at least 44px control/label targets. Additional 320px plus 200% text and increased text spacing passed reflow. This is CSS viewport/text-resize evidence, not a claim of physical-mobile keyboard/safe-area or actual 400% browser-zoom testing.

Measured resting text pairs reached a minimum **6.81:1**; primary/secondary/quiet/danger hover and active text also passed 4.5:1. Native input/error boundaries passed 3:1. Keyboard-visible focus measured 3px outline with 2px separation and a separator shadow; forced-colors retained the real outline. Reduced-motion transitions measured zero and Skeleton had no animation. Keyboard tests covered tab order including skipped disabled/busy controls, checkbox Space, radio arrows, native select arrows and unchanged ZWNJ input. Accessible names, help/error IDs, fieldset/legend, status/alert semantics, preserved bidi identifier text and native duplicate-action prevention passed.

Generated local artifacts live in ignored `test-results/phase-06b`: `evidence.json` (including Playwright accessibility snapshot), `foundations-320.png`, `foundations-390.png`, `foundations-768.png`, `foundations-1280.png` and `foundations-320-text-200.png`. Mobile 390px and desktop 1280px captures were visually inspected for readable Persian/Latin text, wrapped controls and consistent layout. These are review candidates; no human baseline approval, historical pixel match or full screen-reader walkthrough is claimed.

## Design Token Implementation

**PASS — E4/E6.** [Canonical tokens](../design/canonical-design-tokens.md) map directly into `src/ui/tokens.css`; 27 color values/aliases match exactly. All exact new values remain Recommendations. No exact recommendation was changed.

## Typography

**PASS for authorized fallback — E1/E3/E4.** Persian-first family chain, semantic rem scale, unitless line heights, real-weight preference and code/numeric roles compile and reflow. No approved Vazirmatn binary/source/license is present; self-hosting and exact font fidelity remain unimplemented and explicitly unclaimed. No unsafe asset decision was made.

## Color System

**PASS — E4/E6.** Semantic colors centralized; actual resting/hover/active/error/control combinations validated. Danger remains destructive/error meaning; no red stock/discount behavior added. Focus uses an explicit light separator.

## Spacing / Geometry

**PASS — E4/E6.** Canonical small spacing/radius/border/shadow token families implemented. Native controls expand with text and keep at least 44px targets. No automatic Card/elevation composition; static Skeleton requires explicit reserved dimensions.

## Layout Foundations

**PASS — E4.** CSS Container, Section, Stack, Cluster, Grid, Prose and Surface avoid unnecessary wrapper components. Grid fallback is one column at 320px and correct canonical ceilings at wider widths; container never exceeds 80rem.

## Responsive Foundation

**PASS — E4.** Ten widths, boundary-adjacent checks, short landscape and 200% text reflow passed. Foundation media values are centralized. Existing Phase 05 600px product/media styling is an explicit retained legacy exception, not an additional foundation breakpoint.

## RTL Foundation

**PASS — E2/E4.** Existing fa/rtl document retained; logical styles and normal DOM/focus order, code bdi isolation and byte preservation validated. Only explicitly marked horizontal directional icons mirror; no blanket SVG transform.

## Focus System

**PASS — E4.** Tab/Shift+Tab, real outline/separator and forced-colors checks passed. No global outline removal. Later sticky/overlay clipping requires 06C composition validation.

## Buttons

**PASS — E2/E4.** Native type/disabled/busy semantics, preserved loading label/footprint, named IconButton, bounded variants, target size, hover/active contrast and no pending duplicate click dispatch.

## Form Foundations

**PASS — E2/E4.** Visible native labels, requiredness, merged help/error descriptions, invalid/read-only/disabled state, native choice/group/keyboard behavior and retained draft/identifier bytes. No domain validators, option data or facet model in primitives.

## Feedback Components

**PASS — E2/E4.** Persistent context has no unsolicited alert; actual new announcements opt in. Named loading, decorative dimensioned Skeleton and composable empty/error heading/body/action preserve distinct meanings. No timed fake success.

## Accessibility Utilities

**PASS for scoped checks — E2/E4.** Visually hidden supplemental text, accessible loading/name/error relationships, native keyboard behavior, forced colors and reduced motion implemented. No configured axe/other automated scanner was present; existing Playwright semantic/contrast/keyboard checks were used. Human screen-reader, cross-engine and real-device review remain unexecuted. No full WCAG compliance claim.

## Server / Client Boundaries

**PASS — E1/E3/E5/E6.** Zero new `use client` directives/hooks. Pure presentation/native controls are server-compatible; event/request state belongs to later interactive callers. No clientification needed correction.

## Dependency Discipline

**PASS — E5/E6/E7. No new dependencies.** All manifests, pnpm workspace configuration and lockfile hashes remain unchanged. Existing Node/pnpm/TypeScript/Next/React/Playwright pins retained; no install/upgrade, font/icon package, CSS/UI framework or Storybook.

## Founder / Business Guardrails

**PASS — E5/E6/E7 and source review.** Foundation only, no commerce feature/policy or final page composition; no Cart/Checkout/Payment/customer/merchandising behavior.

## Marketing Guardrails

**PASS — E6/E7 and source review.** Recovered requirements versus recommended exact tokens remain labelled. No marketing/health/trust/reviewer/popularity claim or analytics event invented. Test examples are marked and isolated from production routes.

## Sales / Commercial Guardrails

**PASS — E2/E5/E6.** Existing exact IRR renderer preserved; Pricing/Inventory remain authoritative. No conversion, discount, availability calculation or merchandising semantics in foundations.

## Storefront Typecheck

**PASS — E1.** Native affected workspace command, including Next route type generation and new TSX coverage.

## Targeted Tests

**PASS — E2/E4.** Five Node tests plus standalone targeted component browser checks. Assertions cover behavior/semantics/geometry rather than snapshot-only comparisons.

## Storefront Production Build

**PASS — E3.** Actual pinned production build completed; no added public route or client component. No performance benchmark or measured CWV claim.

## Documentation

**PASS — E6/E7.** Implementation audit/API/handoff, token/inventory implementation annotations, current status/README/AGENTS, preserved brief, checkpoint and dedicated validator. Historical Phase 05/06A validators, snapshots and reports remain unchanged.

## Architecture Conformance

**PASS — E5/E6.** Storefront-local UI; no shared UI package, database/backend imports, domain authority, Search logic, secret/config access or obsolete commerce/CMS platform.

## Runtime Scope Compliance

**PASS — E6/E7.** API/domain/database/migrations/worker/Outbox/Media/auth/RBAC and Admin are unchanged. Existing PLP/PDP JSX/logic remains byte-preserved by the scope gate. Visual changes are base font/type/canvas/colors/focus/common spacing/container and overflow-safe grid tracks only; no structural/behavioral redesign.

## Phase 06C Readiness

**PASS for the separately authorized supported shell — E1–E7 and [handoff](../implementation/phase-06b-ui-foundation.md#limitations-and-phase-06c-dependencies).** Foundations are available. Missing font assets, human visual/screen-reader review and Search/Cart/customer/governed-content capabilities remain explicit. Full recovered shell functionality is not claimed ready without its separate capability contracts. 06C was not started.

## Intentionally skipped expensive checks

No clean install, PostgreSQL clean migration, database/API/Pricing/Inventory/Media/S3 integration, transactional Outbox/relay/pg-boss/worker tests, Admin suite, full Chromium commerce E2E, dependency audit or performance benchmark. They exercise unchanged systems and were explicitly excluded by this phase brief. Historical PASS records remain historical evidence only.

## Violations check

No final Header, Footer, Navigation, Mobile Navigation, ProductCard, PLP, PDP or Homepage. No Search functionality, Cart, Checkout, Payment, customer account, Admin redesign, merchandising semantics, commerce architecture change or obsolete commerce/CMS platform. No production fake content, dependency upgrade, automatic commit/deployment, remote configuration or unnecessary full backend suite. Next phase: **06C — Production Storefront Shell**, only after new authorization.
