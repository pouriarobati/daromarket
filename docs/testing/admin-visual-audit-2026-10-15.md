# Admin visual regression audit — 2026-10-15

**Status: REVIEW REQUIRED / Visual gate remains FAIL.** Authenticated functionality and accessibility were checked separately; no baseline was replaced by this work.

## Reason for change

Previously `pnpm --filter @daromarket/admin test:quality` compared encoded PNG buffers byte-for-byte and aborted at the first mismatch. The golden screenshots were committed on 2026-10-03, before the later left-sidebar, font, and navigation decisions. The test also covered ten authenticated routes, while the golden directory contained only five routes × two viewports. A single dashboard failure obscured the state of the remaining pages.

The new `node scripts/admin-quality.mjs --visual-audit` mode:

- Runs the same authenticated route AX checks, API 5xx detection, and approved left-sidebar / mobile drawer checks as existing Admin QA.
- Captures current **1440×900** desktop and **390×844** mobile screenshots of all ten routes, with full-page captures.
- Records whether the golden file is missing, its geometry changed, or its pixels changed, including bounded changed-pixel percentage and region when dimensions match. The diagnostic uses RGBA RGB-distance threshold 45 solely for **triage**; an unmatched original encoded PNG **still fails** the release visual gate.
- Stores untracked evidence at `test-results/admin-visual-audit/{report.json,*.png}`. The output is local and must not be published with user/order/customer data.
- Exits **nonzero** for any unapproved screenshot or missing baseline; it never mutates the ten existing goldens or marks an intentional redesign approved. `--visual-audit`, `--accessibility-only` and `--update-baselines` are mutually exclusive.

## Actual local findings (2026-10-15)

All **20/20** captures completed. Results: **4 changed-pixel matches**, **6 geometry changes**, **10 missing goldens**, **0 byte-identical passes**. The failing exit code is **expected and correct** until a visual sign-off; it does not mean 20 confirmed functional bugs.

| Capture                                             | Measured difference / evidence                                                                                              |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Dashboard desktop                                   | 42.32% changed RGBA pixels above diagnostic threshold; left-sidebar relocation is approved direction but golden predates it |
| Dashboard mobile                                    | 5.28% changed pixels                                                                                                        |
| Orders desktop / mobile                             | 22.98% / 8.78% changed pixels                                                                                               |
| Products desktop                                    | Screenshot height 2678 → 2892 px                                                                                            |
| Products mobile                                     | Screenshot height 2761 → 2974 px                                                                                            |
| Home template desktop / mobile                      | Height 900 → 1067 px / 1194 → 1458 px                                                                                       |
| Jobs desktop / mobile                               | Height 900 → 2791 px / 844 → 3122 px                                                                                        |
| Data Quality, Access, Shipping, Shipments, Articles | Both viewports missing baseline (10 files)                                                                                  |

The geometry changes can reflect longer seeded datasets, UI changes, or regressions; they **must be reviewed**, not automatically accepted. In particular the Jobs page height change is a priority for inspection.

## Approval / exit criteria

1. Design owner reviews each captured screenshot against the currently approved **left-sidebar**, Navy Admin, dense table-first operational direction; specifically inspect Jobs and Products page heights, side-navigation, responsive spacing, overflow, content density and mobile drawer. Review with stable, representative fixtures.
2. Correct confirmed UI regressions with separate bounded patches and browser assertions.
3. Only after visual signoff update the corresponding golden files through the existing explicit baseline update command. Re-run strict `pnpm --filter @daromarket/admin test:quality`; **do not use `--accessibility-only` as visual approval**.
4. Preserve CI fail-closed behavior and ensure generated screenshot files and test credentials remain outside Git. No Production/WordPress data may be written.

## Retained local review artifacts

Before deleting the completed worktree, all 20 current screenshots, 10 prior golden screenshots and the JSON report were copied to `D:\daromarket-audit-reports\2026-10-15\admin-visual`. Open `review.html` there to inspect each pair side by side. This location is outside Git and any removable worktree. The screenshots contain local authenticated Admin fixture data and must remain private; they must not be committed or uploaded to public services.

This work is independent of the WooCommerce PSP, fulfillment, crosswalk, and eight Class-D launch blockers.
