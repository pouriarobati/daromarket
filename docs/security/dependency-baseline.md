# Phase 04 dependency baseline

Status: final registry audit PASS, 2026-09-13; 0 advisories at all reported severities. Exact engine/peer metadata and immutable package integrity values are in the [35-package inventory](../testing/phase-04-package-metadata.json), [compatibility matrix](../implementation/technology-compatibility.md) and root pnpm-lock.yaml. No package floats on latest or a version range.

| Direct dependency group | Purpose and scope |
| --- | --- |
| Node24.21.0 / pnpm12.3.4 / TypeScript6.0.3 | Approved runtime, workspace/lock manager and strict compiler; tooling except deployed Node |
| next16.3.5 / react19.3.0 / react-dom19.3.0 | Approved Storefront SSR and UI runtime; React also Admin |
| vite8.3.0 / @vitejs/plugin-react6.1.1 / react-router8.3.1 | Admin build tooling and separate client router |
| @nestjs/common/core/platform-fastify12.0.1 / fastify5.12.4 / reflect-metadata0.2.2 / rxjs7.8.2 | Backend framework/adapter and required runtime peers |
| kysely0.29.5 / pg8.23.0 / pg-boss12.19.1 | SQL/transaction/migration access, PostgreSQL driver and approved queue foundation |
| ajv8.20.0 / ajv-formats3.0.1 | Strict JSON Schema 2020-12 technical request/response validation |
| openapi-typescript7.13.0 | Development-only canonical OpenAPI type generation; native fetch client adds no HTTP library |
| @aws-sdk/client-s3 3.1131.0 / sharp0.35.4 | Private S3 adapter and verified native image capability; no media workflow yet |
| @opentelemetry/api1.9.1 / resources,sdk-metrics,sdk-trace-node2.11.0 / exporter-metrics-otlp-http,exporter-trace-otlp-http0.222.0 | Matched stable traces/metrics pipeline; no experimental OTel logs or browser instrumentation |
| eslint10.10.0 / typescript-eslint8.70.0 / prettier3.9.6 / @playwright/test1.63.0 | Development-only lint, format and browser tests; unit/integration use Node test runner |
| @types/node24.13.4 / @types/pg8.23.1 / @types/react19.3.0 / @types/react-dom19.3.0 | Development-only strict declarations |

Workspace tooling is dev-only; UI depends on transport/contracts and cannot import server adapters. Runtime images contain production artifacts/dependencies only. Backend tests are excluded from its deploy file list. Docker build context excludes local secrets, references, spike, tools, dependencies and host build outputs. All application images use the pinned Node digest and run as the non-root node user. Garage is local S3 infrastructure only; it is not an approved production provider.

## Findings and disposition

| Finding | Classification | Disposition |
| --- | --- | --- |
| Final repository audit | Observed: 0 advisories at info/low/moderate/high/critical | [Raw final report](../testing/phase-04-final-audit.json); registry totals360, runtime161, development155, optional71 (categories overlap) |
| Initial candidate audit | Observed: 0 advisories | Preserved [raw initial report](../testing/phase-04-initial-candidate-audit.json); not a final graph claim |
| Accepted spike audit | Observed: 0 advisories | Preserved [raw accepted report](../testing/phase-04-compatible-candidate-audit.json) |
| pg-boss12.31 published declaration defect | Compatibility blocker | Rejected; exact12.19.1 passed strict compile and actual queue runtime. Older pin is an explicit maintenance risk; upgrade requires declarations and schema review |
| openapi-typescript7.13 TS5-only peer range | Reviewed metadata incompatibility | Sole exact peer allowedVersions selector accepts6.0.3 after real generation/consumer tests; no broad peer bypass |
| Nest/Fastify internal patch difference | Compatibility blocker resolved in code | Scoped exact override aligns internal and direct Fastify5.12.4; expanded final validation records result |
| Next/SWC/AWS release-age threshold | Reviewed supply-chain exception | Exact entries only, strict age checks thereafter; never globally disabled |
| Native install scripts | Restricted execution | Sharp allowlisted; Nest postinstall disabled. No unrestricted dependency builds |
| Linux browser image default Node24.20 | Runtime mismatch | Validation target explicitly copies Node24.21; pinned Chromium image avoids unverified local browser substitution |
| Local certificate policy | Development-only TLS disabled explicitly | Production database TLS verify-full required; S3 HTTPS required in production |

The final pnpm audit checks both runtime and developer transitive graphs at severity low or above and must fail on findings. Zero registry advisories do not establish absence of vulnerabilities. Container OS vulnerability scanning, production secret management, registry provenance/signing and scheduled dependency updates remain deployment operations work; no scan/signature result is fabricated.

Actions are pinned to immutable first-party release commits: [checkout7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1), [setup-node7.0.0](https://github.com/actions/setup-node/commit/820762786026740c76f36085b0efc47a31fe5020). The wrapper uses contents:read, no persisted checkout credential, no pull_request_target, no production secrets and no deployment permissions. Its portable commands are tested locally; hosted Actions execution requires an actual repository workflow run and is not implied.


The final clean Windows and Linux runs both reported no known vulnerabilities. The 35 direct package entries remain exact. pnpm's native npm distribution emitted an install-script approval notice; the exact platform binary installed and ran successfully without globally allowing install scripts. npm/pnpm update notices did not change the selected versions. Download-speed/retry diagnostics were network conditions, not skipped gates. A temporary Docker stop command warned that --time is deprecated; subsequent operational commands use --timeout. No warning suppression was added.
