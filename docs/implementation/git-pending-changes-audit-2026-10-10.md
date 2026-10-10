# Pending Git changes audit — 2026-10-10

Scope: `daromarket` repository, after `git fetch --all --prune`, read-only inventory across local branches and worktrees. Audit used **patch equivalence** (`git cherry`), Worktree status and current `main` capabilities; branch `ahead` alone does **not** prove its changes are absent from `main`.

## Baseline

- Initial `main` and `origin/main`: `beb40f2`; clean main Worktree.
- 8 Worktrees had uncommitted/untracked changes. These are **not** silently staged, reset, cleaned, committed or discarded.
- 6 local Branches have non-ancestor commits. They are diverged histories, not candidates for blind merge. Existing `main` includes later API, shipping, SMS and WooCommerce migrations through `0066`.

## Branch disposition

| Branch                                     | Git difference vs audited main                       | Disposition                                                                                                                                                                                |
| ------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `fix/ci-format-sms-1009`                   | 1 ahead, patch-equivalent to main (`git cherry` `-`) | Already applied; do not duplicate                                                                                                                                                          |
| `assistant/remaining-sweep-1007`           | 9 ahead, 5 patch-distinct                            | Prettier 3.9.9, TypeScript ESLint 8.71.1, Vite 8.3.2 and SBOM 0.24.3 already present on main. Historical documentation/review needs separate review, not mass merge                        |
| `feat/admin-routes-shipping-services-1008` | 3 ahead, 1 patch-distinct                            | Original Tapin/admin routes work superseded by later migrations and route fixes; direct merge risks overwriting contract/routing updates                                                   |
| `feat/tapin-shipping-integration`          | 3 ahead, 3 patch-distinct; Worktree dirty            | Existing main integrates Tapin, weights, Tipax; untracked scripts/providers remain WIP; direct merge risks regressing current Tipax and payment/checkout                                   |
| `feat/tapin-tipax-runtime-1008`            | 1 ahead, Worktree dirty                              | Original `0060_*` Tipax migration collides with current `0060_sale_channel_policy` and `0061_tapin_tipax_service`; block direct merge                                                      |
| `integration/remaining-unmerged-1008`      | 23 ahead, 15 patch-distinct; Worktree dirty          | Old Content/CI baseline; current main already has updated blog, runner and contract stack. Self-hosted CI/security policy commits must be independently verified before any selective port |

## Dirty Worktrees preserved

`feat/tapin-shipping-integration`, `feat/tapin-tipax-runtime-1008`, `integration/remaining-unmerged-1008`, `feat/launch-blocker-registry`, `feat/product-presentation-enrichment`, `feat/product-presentation-taxonomy`, `assistant/remaining-sweep-1007`, `fix/tapin-checkout-regressions-1009`.

**Selected safe integration:** stale Checkout `PreconditionFailed` used to surface an error but not refresh the Checkout Form's Cart. Ported only the relevant Checkout hunk from `fix/tapin-checkout-regressions-1009` to a fresh branch based on current main, improved to use the existing revision-guarded `refreshCartState()` instead of a direct read/publish that could overwrite concurrent Cart changes. Added a focused Cart refresh test. All unrelated older Tapin/Tipax changes remain untouched.

## Remaining work (production-relevant)

1. **Legacy migration and cutover:** verified six-resource Snapshot and isolated staged historical archive pass; full live-domain customer/order operational handover is NOT done. Resolve 12 missing simple Products, approve 8 Variable parents, create/crosswalk 20 Variations, retain Product `20558` tombstone, preserve guest and unverifiable customer identity. Source currencies are IRT; converted snapshots use IRR ×10. Obtain authenticated final post-freeze Snapshot and apply last Delta with strict idempotency.
2. **Finance:** reconcile 326 historically flagged Orders against PSP ledger/refund/settlement and confirm status mappings for 507 custom-status Orders. Old `date_paid` does not prove PSP settlement. No repeat payment/refund activity during data migration.
3. **Fulfillment:** investigate 427 historical handover-review Orders (not a claim that all are currently in transit), confirm live carrier tracking and operator ownership. Never re-register an already posted parcel or deduct inventory on an historical Order.
4. **Launch evidence:** the eight Class-D entries in `docs/deployment/launch-blockers.json` remain open, despite specific V1 owner decisions in `docs/deployment/launch-blocker-owner-decisions-2026-10-09.md`. In particular, legal/sale policy evidence, SKU stock controls, final URL/redirect validation, qualified content approval, real PSP/shipping infrastructure, PITR/restore/load/alerts/provider contracts and operational Cutover evidence are not established merely by merged code.
5. **Storefront:** dated `docs/project-status.md` states 66 numbered backlog items, 56 implemented and 10 partial/continuous/gated (`SF-BL-004/007/008/032/045/059/062/063/064/065`). Reconcile actual current UI/AX and E2E on a remote Staging deployment; do not infer production acceptance from unit tests.
6. **Git hygiene:** after validated merges and CI, review each dirty Worktree separately. Preserve changes until explicitly validated; retire historical branches only after verifying their unique useful commits are either incorporated or deliberately superseded. Avoid force pushes and merging all heads into current main.

## Safety checks

- Main/remote parity before fast-forward; isolated feature Worktree; no mass `git merge --no-ff` of diverged history.
- Formatting, ESLint, TypeScript typecheck, Storefront test suite and `git diff --check` on selectively integrated files.
- Never claim deployment, operational cutover, live provider payment/shipping or running E2E solely on a code merge.
