# Phase 04 technology compatibility

Status: SPIKE PASS; exact direct versions accepted on 2026-09-12 after Windows and Linux behavior verification. Final repository lockfile and clean validation PASS on2026-09-13; see [final validation](../testing/phase-04-validation.md). The [stack manifest](phase-04-stack-manifest.md) records approved families, candidates and explicit missing-tool decisions.

Sequence: extraction -> package metadata/official constraints -> isolated spike -> accepted exact pins -> repository bootstrap -> fresh frozen install/full validation. Metadata presence is not a PASS. Initial metadata was read directly from registry.npmjs.org on2026-09-12; immutable candidate metadata and runtime commands/results are recorded here.

Observed developer runtime Node24.12.0/npm11.6.2 and Docker Engine29.1.2 Linux/amd64. Docker's sandbox named-pipe denial was resolved through authorized tool elevation; docker version then succeeded. No host upgrade or existing-container mutation was performed.

Candidate Node24.21.0 is the current24 release in the official nodejs.org/dist/index.json. TypeScript6.0.3 stays initial compiler. openapi-typescript7.13.0 declares TypeScript^5.x; this is an explicit warning requiring actual generation/compile validation, not an automatic downgrade. typescript-eslint8.70.0 declares >=4.8.4 <6.1.0 and ESLint10 support. React/ReactDOM19.3.0 align; Nest core/common/platform12.0.1 align; optional unrelated Nest platform packages will not be installed merely to fill optional peers.

The entire ignored .phase04-spike directory and its five labeled containers were removed on2026-09-13 before the final clean installation. Final source has no spike imports. No commerce behavior is tested/created in the spike.

## Candidate constraints

Exact registry engine/peer/optional-peer metadata and tarball integrity are preserved in [the metadata record](../testing/phase-04-package-metadata.json). Metadata alone is not runtime compatibility.

| Package | Exact candidate | Node requirement | Declared peers | Source |
| --- | --- | --- | --- | --- |
| @aws-sdk/client-s3 | 3.1131.0 | >=20.0.0 | none | [registry](https://registry.npmjs.org/%40aws-sdk%2Fclient-s3/3.1131.0) |
| @nestjs/common | 12.0.1 | not declared | rxjs: ^7.1.0; class-validator: >=0.13.2; reflect-metadata: ^0.1.12 &#124;&#124; ^0.2.0; class-transformer: >=0.4.1 | [registry](https://registry.npmjs.org/%40nestjs%2Fcommon/12.0.1) |
| @nestjs/core | 12.0.1 | >= 20 | rxjs: ^7.1.0; @nestjs/common: ^12.0.0; reflect-metadata: ^0.1.12 &#124;&#124; ^0.2.0; @nestjs/websockets: ^12.0.0; @nestjs/microservices: ^12.0.0; @nestjs/platform-express: ^12.0.0 | [registry](https://registry.npmjs.org/%40nestjs%2Fcore/12.0.1) |
| @nestjs/platform-fastify | 12.0.1 | not declared | @nestjs/core: ^12.0.0; @fastify/view: ^10.0.0 &#124;&#124; ^11.0.0 &#124;&#124; ^12.0.0; @nestjs/common: ^12.0.0; @fastify/static: ^10.1.2 | [registry](https://registry.npmjs.org/%40nestjs%2Fplatform-fastify/12.0.1) |
| @opentelemetry/api | 1.9.1 | >=8.0.0 | none | [registry](https://registry.npmjs.org/%40opentelemetry%2Fapi/1.9.1) |
| @opentelemetry/exporter-metrics-otlp-http | 0.222.0 | ^18.19.0 &#124;&#124; >=20.6.0 | @opentelemetry/api: ^1.3.0 | [registry](https://registry.npmjs.org/%40opentelemetry%2Fexporter-metrics-otlp-http/0.222.0) |
| @opentelemetry/exporter-trace-otlp-http | 0.222.0 | ^18.19.0 &#124;&#124; >=20.6.0 | @opentelemetry/api: ^1.3.0 | [registry](https://registry.npmjs.org/%40opentelemetry%2Fexporter-trace-otlp-http/0.222.0) |
| @opentelemetry/resources | 2.11.0 | ^18.19.0 &#124;&#124; >=20.6.0 | @opentelemetry/api: >=1.3.0 <1.10.0 | [registry](https://registry.npmjs.org/%40opentelemetry%2Fresources/2.11.0) |
| @opentelemetry/sdk-metrics | 2.11.0 | ^18.19.0 &#124;&#124; >=20.6.0 | @opentelemetry/api: >=1.9.0 <1.10.0 | [registry](https://registry.npmjs.org/%40opentelemetry%2Fsdk-metrics/2.11.0) |
| @opentelemetry/sdk-trace-node | 2.11.0 | ^18.19.0 &#124;&#124; >=20.6.0 | @opentelemetry/api: >=1.0.0 <1.10.0 | [registry](https://registry.npmjs.org/%40opentelemetry%2Fsdk-trace-node/2.11.0) |
| ajv | 8.20.0 | not declared | none | [registry](https://registry.npmjs.org/ajv/8.20.0) |
| ajv-formats | 3.0.1 | not declared | ajv: ^8.0.0 | [registry](https://registry.npmjs.org/ajv-formats/3.0.1) |
| fastify | 5.12.4 | not declared | none | [registry](https://registry.npmjs.org/fastify/5.12.4) |
| kysely | 0.29.5 | >=22.0.0 | none | [registry](https://registry.npmjs.org/kysely/0.29.5) |
| next | 16.3.5 | >=20.9.0 | sass: ^1.3.0; react: ^18.2.0 &#124;&#124; 19.0.0-rc-de68d2f4-20241204 &#124;&#124; ^19.0.0; react-dom: ^18.2.0 &#124;&#124; 19.0.0-rc-de68d2f4-20241204 &#124;&#124; ^19.0.0; @playwright/test: ^1.51.1; @opentelemetry/api: ^1.1.0; babel-plugin-react-compiler: * | [registry](https://registry.npmjs.org/next/16.3.5) |
| pg | 8.23.0 | >= 16.0.0 | pg-native: >=3.0.1 | [registry](https://registry.npmjs.org/pg/8.23.0) |
| pg-boss | 12.19.1 | >=22.12.0 | none | [registry](https://registry.npmjs.org/pg-boss/12.19.1) |
| react | 19.3.0 | >=0.10.0 | none | [registry](https://registry.npmjs.org/react/19.3.0) |
| react-dom | 19.3.0 | not declared | react: ^19.3.0 | [registry](https://registry.npmjs.org/react-dom/19.3.0) |
| react-router | 8.3.1 | >=22.22.0 | react: >=19.2.7; react-dom: >=19.2.7 | [registry](https://registry.npmjs.org/react-router/8.3.1) |
| reflect-metadata | 0.2.2 | not declared | none | [registry](https://registry.npmjs.org/reflect-metadata/0.2.2) |
| rxjs | 7.8.2 | not declared | none | [registry](https://registry.npmjs.org/rxjs/7.8.2) |
| sharp | 0.35.4 | >=20.9.0 | none | [registry](https://registry.npmjs.org/sharp/0.35.4) |
| @playwright/test | 1.63.0 | >=20 | none | [registry](https://registry.npmjs.org/%40playwright%2Ftest/1.63.0) |
| @types/node | 24.13.4 | not declared | none | [registry](https://registry.npmjs.org/%40types%2Fnode/24.13.4) |
| @types/pg | 8.23.1 | not declared | none | [registry](https://registry.npmjs.org/%40types%2Fpg/8.23.1) |
| @types/react | 19.3.0 | not declared | none | [registry](https://registry.npmjs.org/%40types%2Freact/19.3.0) |
| @types/react-dom | 19.3.0 | not declared | @types/react: ^19.3.0 | [registry](https://registry.npmjs.org/%40types%2Freact-dom/19.3.0) |
| @vitejs/plugin-react | 6.1.1 | ^20.19.0 &#124;&#124; >=22.12.0 | vite: ^8.0.0; oxc-transform-react: ^0.145.0; @rolldown/plugin-babel: ^0.1.7 &#124;&#124; ^0.2.0; babel-plugin-react-compiler: ^1.0.0 | [registry](https://registry.npmjs.org/%40vitejs%2Fplugin-react/6.1.1) |
| eslint | 10.10.0 | ^20.19.0 &#124;&#124; ^22.13.0 &#124;&#124; >=24 | jiti: * | [registry](https://registry.npmjs.org/eslint/10.10.0) |
| openapi-typescript | 7.13.0 | not declared | typescript: ^5.x | [registry](https://registry.npmjs.org/openapi-typescript/7.13.0) |
| prettier | 3.9.6 | >=14 | none | [registry](https://registry.npmjs.org/prettier/3.9.6) |
| typescript | 6.0.3 | >=14.17 | none | [registry](https://registry.npmjs.org/typescript/6.0.3) |
| typescript-eslint | 8.70.0 | ^18.18.0 &#124;&#124; ^20.9.0 &#124;&#124; >=21.1.0 | eslint: ^8.57.0 &#124;&#124; ^9.0.0 &#124;&#124; ^10.0.0; typescript: >=4.8.4 <6.1.0 | [registry](https://registry.npmjs.org/typescript-eslint/8.70.0) |
| vite | 8.3.0 | ^20.19.0 &#124;&#124; >=22.12.0 | tsx: ^4.8.1; jiti: >=1.21.0; less: ^4.0.0; sass: ^1.70.0; yaml: ^2.4.2; stylus: >=0.54.8; terser: ^5.16.0; esbuild: ^0.27.0 &#124;&#124; ^0.28.0; sugarss: ^5.0.0; @types/node: ^20.19.0 &#124;&#124; >=22.12.0; sass-embedded: ^1.70.0; @vitejs/devtools: ^0.7.1 | [registry](https://registry.npmjs.org/vite/8.3.0) |

## Executed spike evidence

Historical spike source was isolated under ignored .phase04-spike (now deleted). Windows x64: Node24.21.0/pnpm12.3.4/TS6.0.3. Target: Linux amd64, Debian bookworm/glibc. Final apps/packages were created only after spike acceptance. No compiler downgrade, declaration-check suppression or vendor patch.

| Intersection | Executed behavior | Current result |
| --- | --- | --- |
| Complete graph installation | pnpm install and repeated frozen-lockfile install | PASS Windows and Linux |
| ESM / TS6 / OpenAPI | openapi-typescript generation and strict NodeNext tsc with skipLibCheck=false, generated response type consumed | PASS with pg-boss12.19.1 |
| Next16 / React19.3 | production build, start, server HTML/title, browser render | PASS Windows and Linux |
| Vite8.3 / plugin-react6.1.1 / Router8.3.1 | typecheck, production build, preview, browser data route | PASS Windows and Linux |
| Nest12 / Fastify5 | compiled health test boots, HTTP200, graceful close | PASS |
| Ajv8 | strict2020-12 schema accepts expected response, rejects invalid/additional fields | PASS; expanded technical request rejection and format checks also passed |
| PG18.6 / pg8 / Kysely0.29 | actual migration, typed query, commit/rollback, runtime DDL denied42501, pg_trgm | PASS |
| pg-boss12.19.1 / PG18 | owner initializes; runtime migrate:false, send/consume/retry once/complete/shutdown | PASS; no Outbox atomicity claim |
| OTel API1/SDK2 | local OTLP trace/metric export, collector outage bounded and span completion nonblocking | PASS |
| ESLint10 / typescript-eslint8 / Node tests | type-aware lint, compiled test runner:7 PASS,0 FAIL,0 skipped | PASS |
| Sharp0.35.4 / Linux Node24.21 | native load, bounded2x2 PNG encode/decode, invalid-image rejection; libvips8.18.6 | PASS |
| S3 SDK / Garage2.4.1 | actual HeadBucket + bounded technical put/get/delete | PASS |
| Playwright1.63 | production Storefront/Admin browser render, no page errors; Chrome153.0.8010.36 | PASS Windows Chrome and pinned Linux Chromium image; direct CDN download failure retained as network evidence |
| Advisory audit | pnpm audit before/after pg-boss replacement | PASS:0 advisories at observed time, not proof of no unknown vulnerabilities |
| Full Linux graph | fresh frozen install, strict compile, same runtime tests, both builds | PASS |
| Final clean repository gates | spike deletion, final lockfile install from no node_modules | PASS Windows and full Linux/Chromium, including final Compose-network/supervisor revalidation |

## Rejected candidate and warning disposition

pg-boss12.31.0 fails a minimal TS6.0.3 strict consumer import with skipLibCheck=false. Reproduce in an isolated exact-pin package: import named PgBoss and export a variable typed typeof PgBoss; run tsc with strict, NodeNext module/resolution, ES2023 and skipLibCheck=false. Five TS2724 errors occur in manager.d.ts(17,27), notifier.d.ts(10), timekeeper.d.ts(11,25): types has no exported ResolvedConstructorOptions. This is a published-declaration failure, separate from the generator peer warning.

Archive inspection found absent declaration/references in samples12.20.0,12.24.1,12.25.1,12.26.4,12.28.1,12.30.0. Inspected12.15.0â€“12.19.1 retain it. Archive inspection is not runtime testing. Candidate12.19.1 was then actually installed, strictly compiled and tested against PostgreSQL18.6 including retry; audit returned0 advisories. This stays within approved pg-boss12; no family ADR revision is required. Revisit after upstream fixes publication, with schema migration/compatibility validation before upgrading. Newer maintenance/scheduling/alternative-driver functionality is not claimed.

[Upstream12.31 source](https://github.com/timgit/pg-boss/tree/12.31.0), [12.19.1 release](https://github.com/timgit/pg-boss/releases/tag/12.19.1), [12.20 changes](https://github.com/timgit/pg-boss/releases/tag/12.20.0), [12.30 maintenance](https://github.com/timgit/pg-boss/releases/tag/12.30.0). Inference: missing internal declaration indicates publishing/stripping, not an application API error. Downgrading TypeScript would not supply an absent export. Replacing the queue would require ADR0016 review; neither performed.

openapi-typescript7.13.0 declares TS^5.x but generation and TS6.0.3 compilation passed. Final config may contain only a narrow exact peer exception after repetition; never ignore unrelated peers. typescript-eslint8.70.0 explicitly includes6.0. Next requires jsx=react-jsx. Kysely0.29 Migrator import is kysely/migration.

Windows sandbox child-process EPERM affected Vite/Playwright; identical builds/tests passed with authorized execution outside it. A pnpm exec using an inconsistent store attempted reconstruction and hit an access failure; consistent project store plus authorized execution restored frozen installation and pnpm exec. Unsupported trial settings autoInstallOnExec/managePackageManagerVersions were rejected and removed. Download timeouts/retries are network diagnostics, not compiler compatibility success.

Initial pnpm installation added exact minimumReleaseAgeExclude entries for explicitly requested Next/SWC/AWS versions. Final config must freeze reviewed exceptions and use minimumReleaseAgeStrict to prevent silent additions. Native scripts allowlisted; Nest postinstall disabled. npm wrapper warned about pnpm install-script approval; exact pnpm binaries executed on both Windows and Linux. Installer behavior must be documented.

## Image evidence

| Image candidate | Observed immutable digest | Scope |
| --- | --- | --- |
| node:24.21.0-bookworm-slim | sha256:2fe369e969550cde8e867afc3fe370b260140cab4a23d467074295b42163d553 | Linux target |
| postgres:18.6-bookworm | sha256:1c59e2c3c818eaa0f0628f695b36e7c9e362d6b219b36a54a32df645cbd7e1af | test PG |
| dxflrs/garage:v2.4.1 | sha256:9c96caa2612d3411acc5b0e6701fb238dbfba33e533a6d7d3d811a4b12d0d020 | development S3 only |
| mcr.microsoft.com/playwright:v1.63.0-noble | sha256:eff16c30e6f3f4af0a03fa4b706120d5e9b0891c344a27d64559aff5900a4a27 | test browser; application Node still pinned24.21 |

Windows Node archive SHA256 verified:158f7685b44de51f6c0df1d153526cbcd3e1bc739a8dfc607721cef75de9e541. [Official SHASUMS](https://nodejs.org/dist/v24.21.0/SHASUMS256.txt), [PG releases](https://www.postgresql.org/docs/release/), [Garage releases](https://garagehq.deuxfleurs.fr/_releases.html), [Garage setup](https://garagehq.deuxfleurs.fr/documentation/quick-start/), [OTel stable signals](https://opentelemetry.io/docs/languages/js/), [Nest12 ESM guide](https://docs.nestjs.com/migration-guide).


## Exact set acceptance checkpoint

All compatibility intersections passed on Windows and the pinned Linux Node24.21 target. The same complete candidate graph installed frozen on Linux, strictly compiled, passed seven runtime tests and both production builds. Expanded Nest/Ajv query rejection and date-time format tests passed on both platforms. OpenTelemetry was initialized before dynamic Nest/Fastify imports and observed a technical HTTP trace/metric on both platforms.

Playwright's pinned Linux Chromium image rendered both Linux production builds successfully. That image contains Node24.20 by default; the probe explicitly ran the verified Node24.21 binary from the target image. This resolves the bundled-browser CDN network failure without changing the application runtime. Windows Chrome testing remains additional evidence.

Strict peer checks now pass with the sole exact allowedVersions selector openapi-typescript@7.13.0>typescript=6.0.3. Repeated generation was byte-identical. No unrelated peer warnings remain. pg-boss12.19.1 with queue schema31 is the accepted version;12.31.0 is rejected for the documented declarations defect. All other34 direct package rows retain their recorded exact candidates, now accepted. No original ADR family changed.

Accepted immutable images are the digests in the image table. This historical checkpoint authorized final source/manifests under the Phase04 brief. The later clean install/full-gate requirement was satisfied on2026-09-13 and is recorded separately in final validation.


## Expanded final integration findings (2026-09-13)

Typed final HTTP hooks exposed the transitive Fastify5.12.1 bundled by Nest platform-fastify12.0.1 versus direct5.12.4. The spike was expanded with typed request/reply hooks and an exact Nest-only override to5.12.4. Strict compile, lint, four framework/Ajv/Sharp/React tests and telemetry-before-framework import passed on Windows and Linux. Linux bind-mounted lint/import I/O was unusually slow but the original run completed successfully. A redundant docker exec probe raced the container exit and failed without test output; the original complete run is the evidence, not that extra invocation. Final lockfile contains the same narrow override; declaration checking remains enabled.

Final repository integration also caught extension-suffixed imports that Turbopack did not resolve and duplicate Fastify error/not-found handler registration after Nest initialization. Storefront uses bundler-resolved local imports; the global Nest filter owns the existing adapter handlers. These were source-integration fixes within approved versions, not reasons to downgrade the toolchain. Their final gate results are in the Phase04 validation record.


Final acceptance: exact pins and lockfile retained; all final workspaces and the full Chromium gate PASS.13 final Node tests passed with0 skips. The supervisor now detects children that exit before monitoring is attached. Remaining maintenance risks are the narrowly documented peer/Fastify exceptions, older compatible pg-boss pin, and later production/design/feature gates.
