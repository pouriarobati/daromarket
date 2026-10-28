# CodSpeed Search Benchmark Harness

Status: **prepared, not yet authenticated or measured** (2026-10-28).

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

1. Use a Linux environment with Node.js **24.21.0**, pnpm **12.3.4** and the
   CodSpeed CLI. The CLI currently officially supports Ubuntu/Debian Linux.
2. Build the API and its workspace dependencies **before** measuring.
3. Supply the test profile in `.local/test.env` and optional
   `.local/security.env`, or set an equivalent `DARO_ENV=test` and
   `DARO_DB_URL` through the local secrets mechanism.
4. The harness calls `assertTestDatabase` before opening a connection. Never
   relax this guard, and never point the harness at Production.
5. Authenticate using `codspeed auth login`. Do not put its token into the
   repository or copy it into logs.

In the repository root, run `codspeed run -m walltime --repository robatec/daromarket`
after the CodSpeed GitHub App has been authorized for that repository. CodSpeed
executes the six commands defined by `codspeed.yml`. Results should be compared
through CodSpeed run IDs and its comparison tools, not manually quoted from
uncontrolled local timings.

## Measurement limitations

- CodSpeed CLI's command harness includes Node.js startup, module imports
  and database connection setup. Four queries per command reduce (but do not
  remove) this overhead; use controlled before/after runs with the same
  environment and dataset.
- Each run observes the current test dataset; it is not a synthetic
  production-scale benchmark. Catalog counts and query distribution should
  be recorded alongside the run.
- WSL2 may restrict kernel performance counters. A dedicated CodSpeed
  macro runner or supported Linux host is preferred for reliable walltime
  comparison. Do not claim a regression or improvement if the instrument
  cannot profile the host correctly.
- CI integration is intentionally deferred until the repository owner
  authorizes the CodSpeed GitHub App and test infrastructure is provisioned.
- Only change one Search optimization at a time, validate matching,
  ranking, facets, stock ordering and pagination, then compare CodSpeed
  simulation/walltime results as supported by the benchmark type.
