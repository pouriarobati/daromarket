# Worktree reconciliation — 2026-10-15

## Scope and source of truth

Reconciled 117 recorded worktrees against `origin/main` at `f1e1922`.
The initial audit found **no branch-tip commits absent from main**. Git
metadata for 97 nonexistent worktrees was pruned. Twelve registered worktrees
remained, including the primary checkout; eleven contained uncommitted changes.

Recovery materials are retained locally, **not committed**:
`D:\daromarket-worktree-backups\2026-10-15`.
The `manifest.json` and `orphan-working-copies/verified-manifest.json`
describe recoverable patches and copied files. Review this material before
deleting any remaining local worktree.

## Decision ledger

| Worktree                        | Outcome                                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| wordpress-blog-1011             | Commit already integrated; only verification log remains                                                                              |
| daromarket-tapin                | Shipping weights and Tipax geography superseded by migrations 0062–0063; preserve six original draft files in backup                  |
| footer-enamad-treatment         | Obsolete migration renumbering and API contract diffs; **do not replay historical OpenAPI changes**                                   |
| home-visual-parity-1011         | Only local validation/install logs                                                                                                    |
| integration-remaining-1008      | Home readings-section normalization already present in main                                                                           |
| launch-blocker-registry         | Earlier draft incorrectly marked some evidence-dependent launch gates `resolved`; retain newer `evidence_pending` policy              |
| payment-local-sim-1010          | Historical simulator and Zibal route changes refer to superseded provider architecture; manual domain review required before any port |
| product-presentation-enrichment | Migration, enrichment rules and CLI wiring already integrated in main                                                                 |
| product-presentation-taxonomy   | Untracked manual catalog/marketing backfill script retained for separate safety review; not a production migration                    |
| remaining-sweep-1007            | Temporary Node setup/runtime files, not application code                                                                              |
| tapin-checkout-1009             | Tapin tare calculation already implemented as `tapinPackageTareGrams`; added a regression test for no double-counted weight           |

## Integration and cleanup rules

1. No historical migration filename or generated contract is accepted merely because its patch applies.
2. No pending legal/compliance or operational production gate may be marked resolved without evidence.
3. Do not enable live gateways or make writes to WordPress production through recovery scripts.
4. Do not force-merge old files across incompatible domain implementations; recover independent behavior with explicit acceptance tests.
5. Check backup file hashes and resolve any remaining worktree changes before cleanup.
6. The safety incident involving an incorrectly interpreted Windows directory-removal command was stopped; checking the existence of core paths is **not** a proof of no collateral deletion. Any further cleanup must use an exact allowlisted path with no shell interpolation.

## Verified cleanup result — 2026-10-15

- The registered worktree count went from **117 to 1**: 97 dead records
  pruned; eight previously clean worktrees removed; eleven uncommitted
  worktrees archived and removed.
- All **15 unregistered/orphan directories** under the old worktrees
  directory were SHA-256 verified against copies on drive D and deleted.
- All eleven previously uncommitted worktrees received full working-file
  archives (excluding reinstallable dependencies, Git metadata and build
  caches). Recovery inventory:
  `D:\daromarket-worktree-backups\2026-10-15\wip-working-copies\manifest.json`.
- The integration worktree used for verification was removed after its
  commit reached `main`. The only registered worktree is the primary
  repository checkout on `main`.
- The older worktree patch/code archives remain **local to drive D**.
  Superseded or unreviewed experimental code was intentionally **not**
  force-merged into production. A later review can restore individual files.
- No WordPress production changes, schema migrations or live payment calls
  were made as part of this recovery/cleanup.
