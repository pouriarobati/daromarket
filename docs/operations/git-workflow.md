# Daromarket Git and local-preview workflow

**Status:** Approved by project owner on 2026-10-16. **Applies to all future feature, fix, documentation and maintenance work.**

## Decision

There is one authoritative integration branch: **`main`**, mirrored to `origin/main` on GitHub. Each independently testable feature/fix uses a separate topic branch and, when appropriate, a dedicated Git worktree. Contributors **never develop or commit directly on `main`**. A feature is released by validating it, rebasing it onto current `main` when safe, **fast-forward merging it into the local `main`**, and **pushing the local `main` to GitHub**. After a successful push, update, build, restart and verify the local preview as a distinct, required operational step.

This supersedes the earlier practice of pushing `feature HEAD` directly to `origin/main` (`git push origin HEAD:main`). That shortcut can fast-forward GitHub, but bypasses the explicit local integration and release verification step.

### Stable local paths (Windows)

| Purpose | Path / source |
| --- | --- |
| Authoritative **Git repository / common worktree registry** | `D:\Daromarket\project` (currently checks out a separate historical branch; **not** the runtime or integration branch) |
| **Integration worktree** on local `main` | `D:\Daromarket\main` |
| **Independent feature worktrees** | `D:\Daromarket\worktrees\<topic>` |
| **Running localhost** (separate build/deployment checkout, detached at last verified commit) | `D:\Daromarket\worktrees\local-main-preview-20261016` until intentionally replaced |
| **Obsolete C: clone** | `C:\Users\p.robati\Desktop\daromarket` — archive/reference only; do not develop, build or launch services from here |

The C: clone has its own Git metadata and historical `main`; it is **not** another integration authority. Do not delete, reset, or manipulate it without a separate inventory and explicit authorization. The existing unmerged worktrees and their files must likewise remain untouched until individually reconciled. Worktrees in the D: registry share Git history; do not copy or manually move their `.git` links.

## Per-feature contract

1. **Create a worktree from updated `main`.** Ensure the integration worktree is clean and `git fetch origin main` then `git merge --ff-only origin/main` succeeds. If local `main` is already ahead due to an unpushed validated release, publish/resolve that release **before** opening another feature.
2. **Develop only on the topic branch.** Use short, task-oriented commits. Do not touch the original live production website, real payment services, or production data.
3. **Validate the branch.** Choose the correct domain gates (unit/integration/API/component/E2E/visual/security, TypeScript, lint, build, and `git diff --check`). For consequential changes run `pnpm check` in a correctly pinned environment. Report test scope and limitations; tests passing on one worktree are not proof of live deployment.
4. **Update before merging.** Fetch `origin/main`; if the topic branch is behind, use `git rebase origin/main` for an **unshared** branch. Resolve each conflict intentionally, inspect affected domains, rerun relevant tests, and confirm no expected changes disappeared. For shared/published branches, coordinate before rewriting history; a merge may be safer. **Never rebase, reset or force-push shared `main`.**
5. **Promote through local `main`.** Check that both worktrees are clean, re-fetch, fast-forward the integration worktree to `origin/main`, then `git merge --ff-only <feature-branch>` **in `D:\Daromarket\main`**. If the fast-forward fails, stop: rebase the feature and retest; do not invent a conflict resolution on `main`. Verify the resulting commit and run integration smoke checks.
6. **Publish from local `main`.** After feature/integration checks pass, prefer `pnpm local:preview:publish` to build/preflight, push `main` and refresh Localhost in one verified command; alternatively, use `git push origin main` followed by `pnpm local:preview:deploy`. If the remote advanced, the push must fail safely; fetch, reconcile the new commits and rerun verification. **Never use `--force` or `--force-with-lease` on `main`.**
7. **Refresh the preview.** Prefer `pnpm local:preview:publish` from the stable `main` worktree after validation: it stages the build, runs local smoke tests, pushes `main`, and cuts over with rollback. For an already-pushed `main`, use `pnpm local:preview:deploy`. See [local preview release procedure](local-preview-release.md). Build the verified `main` revision into the independent preview checkout; keep the currently healthy runtime online during candidate build and health checks whenever possible. Restart **only** the owned local Daromarket processes, preserving test/dev DB volumes, secrets and all safe provider-disable settings. Verify HTTP status, correct asset hashes/commit, checkout paths, and Admin/Storefront in a browser. If build/health fails, **keep or restore the previous healthy preview**, leave the new Git commit on `main`, and explicitly report that localhost has not yet been deployed.
8. **Clean up only after verification.** Verify `origin/main` contains the feature tip, check the worktree is clean and has no running processes, then `git worktree remove <path>` and `git branch -d <feature>`. Never use `worktree remove --force`, `branch -D`, `git clean -fdx`, or delete a dirty/unmerged worktree to make this workflow pass.

## Commands (PowerShell example)

Replace the example name with a unique descriptive slug; execute these commands from the **correct repositories**:

```powershell
$main = 'D:\Daromarket\main'
$feature = 'D:\Daromarket\worktrees\feat-search-improvements'
$branch = 'feat/search-improvements'

# Create work from the latest published baseline
git -C $main status --short
git -C $main fetch origin main
git -C $main merge --ff-only origin/main
git -C $main worktree add -b $branch $feature main

# Implement and commit in $feature, then validate and reconcile
git -C $feature status --short
git -C $feature fetch origin main
git -C $feature rebase origin/main
# Run the relevant tests, review diff, commit as appropriate

# Integrate ONLY from the stable main worktree
git -C $main status --short
git -C $feature status --short
git -C $main fetch origin main
git -C $main merge --ff-only origin/main
git -C $main merge --ff-only $branch
git -C $main log -1 --oneline
# Run integration/smoke checks
git -C $main push origin main

# Deploy validated main to localhost, verify exact commit, THEN clean up
git -C $main fetch origin main
git -C $main merge-base --is-ancestor $branch origin/main
git -C $main worktree remove $feature
git -C $main branch -d $branch
```

**Do not mechanically execute this sequence with dirty trees, failed commands, a failed build, or an occupied topic worktree.** The test/build and preview steps are explicit quality gates, not optional comments. `git status --short` must yield no lines before moving between critical steps.

## Multiple features, rebases and conflicts

If A and B both originate from the same old `main`: complete and publish A first; then fetch/rebase B onto the now-current `origin/main`, rerun B's tests, and promote B separately. Do not merge stale B against a different integration baseline. If a feature was already pushed to a shared remote branch, **do not force-push its rewritten history without consent**, even with `--force-with-lease`; choose a coordinated merge if preferable. During unresolved conflicts, `git rebase --abort` returns the feature to its pre-rebase state. Preserve database migrations, generated API contracts, and order/payment invariants manually; never accept conflict sides blindly.

A PR may provide additional review or GitHub checks, but is not a substitute for the owner's approved local-merge-first process. GitHub CI on `main` runs **after** a local-first push; if it fails, correct it through a new feature branch instead of rewriting `main`.

## Why preview is separate

A successful `git push` does **not** update a running Next.js/Vite production build. The prior localhost outage was caused by C: launching an older build while GitHub `main` advanced. The preview must always expose its **running commit and build status**; `main` Git history and live local build versions are different facts. On Windows use the documented Webpack fallback when Turbopack rejects cross-worktree `node_modules` junctions. Neither the preview nor this procedure changes the existing `daromarket.com` production environment.

## Local guardrails (installed only in the D: repository)

The repository includes opt-in scripts `.githooks/pre-commit` and `.githooks/pre-push`. On the shared D: worktree registry, configure `core.hooksPath` to the **stable main worktree**:

```powershell
git -C D:\Daromarket\main config --local core.hooksPath 'D:/Daromarket/main/.githooks'
git -C D:\Daromarket\main config --local pull.ff only
git -C D:\Daromarket\main config --local push.default simple
```

The pre-commit hook rejects commits made **while on `main`**; the pre-push hook rejects attempts to publish `main` from any other checked-out branch or when the remote tip cannot be proven an ancestor of the proposed local tip. It also refuses an unclean tracked `main`. The hooks **do not** run on GitHub or in unrelated clones, are not a substitute for review/CI, and can be bypassed by intentionally disabling hooks; do not claim global branch protection. Keep `main` push fast-forward-only. A `git merge --ff-only` updates the branch pointer without direct commits and remains allowed.

## Ownership and release stop conditions

- **Never auto-merge** just because a test or code formatter returned zero.
- **Stop** on dirty main, missing tests, divergent remote/main, unexpected database/provider access, unresolved conflict, absent preview-readiness or failed integration checks.
- Record a concise release receipt with branch, commit, rebase status, checks, push confirmation, preview commit and cleanup result.
- **Do not equate** `main` push, local preview readiness or CI PASS with approval to deploy to real Production; Class-D launch blockers still apply.
