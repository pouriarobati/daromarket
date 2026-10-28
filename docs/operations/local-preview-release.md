# Localhost release after a feature is merged into local main

**Scope:** Windows developer workstation only. This **does not deploy** the public site, run DB migrations, rotate secrets, reset Docker volumes, or enable live SMS, Tapin, Zibal, Digipay or NikSMS sync.

## Why this exists

A fast-forward merge/push advances the Git branch but **not** a previously built Next.js/Vite/API process. From 2026-10-16 onward, the stable integration worktree lives at `D:\Daromarket\main`; a local preview is a separately built detached checkout at a recorded commit. Worktrees with unmerged changes and the old C: clone are not sources for this release command.

## Operator workflow

After completing review, testing, safe rebase, and `git merge --ff-only <feature>` **in the local main worktree**, the preferred one-command release is:

```powershell
cd D:\Daromarket\main
pnpm local:preview:publish
```

This command confirms local `main` is a clean Fast-forward of GitHub `main`, builds and checks the candidate **before** publishing, then runs `git push origin main` (no force) and deploys to Localhost with rollback safeguards. If either the build/preflight or the Push fails, the current Localhost remains active.

For an already-pushed `main`, use the separate `pnpm local:preview:check`, `pnpm local:preview:prepare`, and `pnpm local:preview:deploy` commands. Their corresponding Node flags are `--check`, `--prepare`, and `--deploy`. `--publish` is the combined publish-and-deploy operation.

For intentionally **local-only changes** that must not reach GitHub, run `pnpm local:preview:deploy-local` from the clean, reviewed local `main`. This opt-in mode permits `main` to be ahead of the locally cached `origin/main` while requiring that cached tip to be its ancestor. It does not contact GitHub; the cached tip may be stale, which is acceptable for a laptop-only preview. It builds and health-checks the candidate and uses the same guarded cutover/rollback as `--deploy`, but **never invokes `git push`**. The changes remain unpublished until a separate, explicitly approved GitHub publication.

- `--check`: read-only check that local `main` is clean and has the current GitHub `main` as its ancestor (it may be ahead before publishing), and that the running preview belongs to the expected supervisor (if running).
- `--prepare`: create or reuse a **clean** detached release worktree under `D:\Daromarket\releases\<sha>`, install dependencies from that release's frozen lockfile, verify direct exact pins, and link existing local .env data, build API/Admin/Storefront. The Storefront uses Next `--webpack` only on Windows because Turbopack rejects this machine's cross-worktree junction. Run an isolated candidate API (3310), Storefront (3300/3302), Admin (14174); **do not run a second worker**, and check GET/health/assets before shutting down staging. The existing localhost stays online. Never change schema during release.
- `--deploy`: runs the same preparation and preflight, **then only** retires a recognized old Daromarket supervisor that owns all existing localhost ports 3000, 3100, 3101, 4173 (the internal Next port is also confirmed free before launch). Starts the new revision, verifies all services, and records an atomic `.local/preview-release-state.json` receipt. If a service fails, it terminates the failed supervisor and attempts to restart the previous release. Rollback is a **best-effort local process rollback**, not a DB rollback or zero-downtime proxy cutover. If even rollback fails, notify the operator immediately.

Both Build/preflight and cutover stop on any unexpected port owner, invalid HEAD, checkout mutation, missing pinned dependencies, existing release path with the wrong commit, failed readiness or an active release lock. Do not `git reset --hard`, `git clean`, change Docker, delete an unmerged worktree, or call real provider APIs to overcome failures. The old healthy release directory is intentionally retained. Only the current release and **one** immediately previous successful release are retained for rollback. After an acknowledged healthy cutover, retention removes older **detached** snapshots only if their full commit is merged into main, their SHA matches the release directory, Git status is clean, no Node process references them, and every reparse-point target is inside the known local project or that release. Junctions are unlinked instead of recursively deleting shared targets. A blocked cleanup is logged and **never** turns a healthy cutover into a destructive rollback. A failed cutover performs no retention cleanup.

**Safety controls:** local environments are loaded from existing ignored `.local` files; the supervisor force-disables NikSMS contact sync, outbound SMS, Tapin, Zibal and Digipay **after** reading the profiles, independent of any existing env contents. The release script does not output these secrets. Do not use this tool for staging or Production. When new providers are integrated, review and update the denylist before enabling automated local cutover.

## Limitations

- Uses distinct ports for preflight, then a short interruption on live cutover because localhost ports are fixed. It does **not** implement a zero-downtime reverse proxy.
- Does not infer missing migration readiness or apply migrations automatically. Run an explicitly approved migration/rehearsal in advance and keep rollback compatibility in mind.
- Does not run the entire `pnpm check` or CI on every release. **Feature and integration gates must pass before merge/push.** The release preflight validates built artifacts, local HTTP and service health only. Owner visual approval remains separate.
- The **first transition** may adopt the known pre-existing `.runtime-preview/launch-local-main-safe.mjs` supervisor only after verifying each occupied localhost service shares that same parent PID. Subsequent transitions require the tracked release state PID and the managed supervisor filename.
- If GitHub is unreachable, `--check` fails closed; do not treat a cached `origin/main` as proof of a completed push.
- If live port listeners are not owned by the expected local supervisor, **nothing is stopped**; resolve port ownership deliberately instead of using taskkill against unrelated processes.
- No automatic hook is attached to GitHub pushes: Git has no standard `post-push` hook. Invoke `local:preview:deploy` as the **mandatory next release command** after each successful push, or integrate this same safe command later into an explicitly approved, isolated automation service.

See [approved Git workflow](git-workflow.md). Keep `preview-release-state.json` and runtime logs ignored; neither secrets nor release logs belong in commits.
