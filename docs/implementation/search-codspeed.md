# CodSpeed Search Benchmark Harness

Status: **CI harness prepared, database-search baseline not yet measured** (2026-10-28). The connected CodSpeed project already has a successful Wizard run with 16 **JavaScript CPU-simulation** benchmarks (run `6ae1c1d96d3a2ad7405e5f19`). Those microbenchmarks are **not** measurements of the database search workloads described below.

The search benchmark complements the existing `pnpm performance:discovery` local
SQL-plan report. It does **not** replace integration tests or imply an approved
Production performance budget.

## Coverage

`codspeed.yml` defines six isolated test-database workloads:

- Exact product title (an active, visible title of approximately 20 characters)
- Two-character Persian prefix (`اه`)
- Persian equivalence (`اهن`)
- Typo-enabled fuzzy search (`ویتامبن`)
- Multi-word fuzzy search (`مولتی ویتامن`)
- Best-selling sort on `ویتامین`

Each workload invokes the real Search application function four times in a
read-only transaction. They all use the existing Product, Route, Price,
Inventory and Facet logic. The output contains only scenario labels and
aggregate result counts; it never prints raw database credentials or the
selected product title.

## Safety prerequisites

1. Use a Linux environment with Node.js **24.21.0** and pnpm **12.3.4**.
2. The `.github/workflows/codspeed-search.yml` job creates a **disposable CI test database**, migrates it, builds the API, and executes `codspeed-search-seed.mjs` to insert **2,400 synthetic active products** with searchable document projections, prices, and inventory. The seed refuses to run unless both `GITHUB_ACTIONS` and `DARO_CI_EPHEMERAL` are `true`.
3. The harness calls `assertTestDatabase` before opening a connection. Never
   relax this guard, and never point the harness at Production.
4. CodSpeed's GitHub action authenticates using the workflow's OIDC permission (`id-token: write`), which does **not** require signing in to a personal WSL CLI or storing a repository token.
5. For standalone local measurements, a test-only `.local/test.env` and CodSpeed CLI authentication are still needed. Do not put credentials into the repository or logs.

Once the workflow is on GitHub, run its `workflow_dispatch` or open a pull request to execute the six benchmark commands from `codspeed.yml` against its synthetic fixture. The repository was already connected to CodSpeed by the owner. **A successful workflow run is required before claiming API-search baseline latency or any optimization improvement.** Compare before/after SQL runs using the same workflow, fixture count and runner, via CodSpeed run IDs.

## Measurement limitations

- CodSpeed CLI's command harness includes Node.js startup, module imports
  and database connection setup. Four queries per command reduce (but do not
  remove) this overhead; use controlled before/after runs with the same
  environment and dataset.
- The CI dataset consists of 2,400 synthetic products, not a sampled real catalog. It is a **repeatable scale proxy**, not evidence of Production latency. The fixed catalog shape and query distribution should be compared across runs.
- WSL2 may restrict kernel performance counters. A dedicated CodSpeed
  macro runner or supported Linux host is preferred for reliable walltime
  comparison. Do not claim a regression or improvement if the instrument
  cannot profile the host correctly.
- CI configuration is prepared. Its success, OIDC permissions, fixture correctness, and actual benchmark execution must still be verified on GitHub; until then, end-to-end performance is **unmeasured**.
- Only change one Search optimization at a time, validate matching,
  ranking, facets, stock ordering and pagination, then compare CodSpeed
  simulation/walltime results as supported by the benchmark type.
