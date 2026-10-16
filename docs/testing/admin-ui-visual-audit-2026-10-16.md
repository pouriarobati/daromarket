# Admin UI/UX Visual Audit and Mobile Shipping Fix — 2026-10-16

Status: **Code remediation reviewed locally; baseline acceptance OPEN.** This note does not approve changing production data, the ten existing visual goldens, or a deployment.

## Evidence and environment

- Checked latest `origin/main` in an isolated D: worktree using `scripts/admin-quality.mjs --visual-audit`, local test PostgreSQL, disposable test-only staff account, and dedicated QA ports 13100 (API) / 14173 (Admin).
- Visual audit captured **20 current screens** (10 Admin routes x desktop 1440x900 and mobile 390x844). Existing Golden Screenshots were **not changed**. All 20 have an unapproved difference vs historical review: 10 old screens differ and 10 newer screens lack an approved reference. The old baseline set predates the owner-requested right-hand RTL sidebar and later Admin features, so differences are not automatically regressions. Review/approval remains open.
- Audit completed screen capture and functional accessibility checks without Admin HTTP 5xx or browser runtime errors; the command exits 1 deliberately because visual baselines still differ/are missing. A successful screenshot run is **not** a blanket UX release acceptance.
- Review-only artifacts are saved outside Git under `D:\Daromarket\project\.local\admin-visual-review\2026-10-16\` for owner comparison and must never overwrite approved goldens without an explicit design acceptance.

## Observed defect and targeted fix

**Observed:** Shipping Admin /shipping on mobile rendered all shipping rules in a min-width 800px table. Columns were cut off and the full-page screenshot became excessively tall. `inactive` appeared untranslated in the provider service badge. Some old test media assets returned missing images.

**Remediation:**
- Preserve the dense desktop operational table; render a dedicated accessible mobile card list at widths <=760px.
- Paginate the existing rule list by **10 records per page**, on both desktop and mobile, with previous/next controls, disabled boundaries, and Persian range labels. This changes presentation only, not shipping rules, admin permissions or Tapin quote ownership.
- Include method name/code, service status, zone/province/city, pricing source, free-over threshold and ETA in the card. The technical editing action remains permission-gated and visible only when Advanced Settings is open.
- Add a resilient icon fallback when a media derivative URL cannot be loaded. Display `inactive` as Persian `غیرفعال` through the existing shared StatusBadge dictionary.
- The Admin quality harness now defaults to ports 13100/14173 and explicitly fails **before** building or provisioning staff if either port is already in use; overrides remain supported. Verified against occupied localhost:4173 without touching that running service.
- Browser screenshot after the change shows Shipping mobile width **390px**, height **4524px**, limited first-page cards, no truncated desktop columns, and a visible page 1/7 control for the existing populated test DB. This is fixture-specific evidence, not a production metric.

## Tests and remaining acceptance

- Focused Admin shipping tests cover pagination contract, mobile/desktop view separation, no broken-image placeholder, Persian status label, and preservation of capability-gated provider controls.
- Admin TypeScript typecheck, ESLint and four focused tests pass. The authenticated `--accessibility-only` browser run also **PASS** after the fix: desktop 1440px, mobile 390px, plus compact 320px Products/Jobs/Shipping; it exercises Shipping page-next navigation, verifies the mobile cards stay within viewport, confirms the approved right sidebar and checks for runtime errors and Admin HTTP 5xx. It intentionally does not approve visual goldens.
- The visual audit covers desktop/mobile Admin routes including Dashboard, Products, Home Template, Orders, Jobs, Data Quality, Access, Shipping, Shipments and Articles; it does not replace owner-approved visual golden reviews. All **21 files, 13.09 MiB** (20 screenshots + report) were preserved outside the disposable worktree under the local review path above. QA ports were verified closed after testing.
- Outstanding: approve the ten changed existing snapshots vs the latest right-sidebar design; create and approve separate goldens for the ten newer route/viewport combinations, validate on real 320/375/390/430px devices, and validate multi-page Shipping UI with realistic provider data. Full Tapin/Tipax integration and Provider Sync remain separate launch gates. Do not label DM-FIX-02 fully closed on this evidence.
