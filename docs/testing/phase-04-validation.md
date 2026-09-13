# Phase 04 validation

Status: PASS — Phase 04 Complete, 2026-09-13. Clean installation and the complete final Linux/Chromium gate passed.

The [original brief](../../references/external/phase-04-request.original.txt) authorizes technical bootstrap only. [Input hashes](phase-04-input-snapshot.json) preserve the approved architecture/domain/data/API contracts. Existing Phase 03/03.5 uncommitted documentation was retained; no commit, reset, remote, production deployment or business-data reset was performed.

## Compatibility evidence

The [exact matrix](../implementation/technology-compatibility.md) records registry engines/peers, strict TypeScript 6 compilation and Windows/Linux framework/infrastructure/browser probes. The pg-boss 12.31 declarations defect was reproduced and rejected; 12.19.1 passed actual runtime/migration/retry tests. openapi-typescript's narrow TypeScript 6 peer exception is backed by real deterministic generation and consumer compilation.

Expanded final Fastify hooks exposed Nest's bundled 5.12.1 versus direct 5.12.4 type identity conflict. The spike was expanded to reproduce typed hooks; the exact override is scoped to Nest platform-fastify 12.0.1. Windows and Linux revalidation passed strict compilation, lint, four framework tests and telemetry-before-import execution. Final repository gates are recorded below. Declaration checking stays enabled.

## Final acceptance register

| Gate | Status | Evidence |
| --- | --- | --- |
| Architecture extraction and original contract review | PASS | Input snapshot, stack manifest, preserved Phase 03.5 validation |
| Isolated core Windows/Linux spike | PASS | Compatibility matrix; real PG/S3/queue/Sharp/OTel/SSR/browser probes |
| Expanded Fastify alignment | PASS | Windows/Linux compile, lint, 4 tests and OTel initialization-order probe |
| Final workspace frozen install | PASS | All seven final node_modules paths removed; Windows frozen install293 packages; uncached Linux frozen install294 packages (platform optional binaries differ) |
| Import graph / lint / strict typecheck | PASS | All six workspaces; positive/negative ownership fixtures; strict TS6 declaration checks enabled |
| Unit / API / component / configuration tests | PASS | 11 Node tests:4 tooling,1 client,4 API/config/OTel,1 Storefront,1 Admin;0 skipped |
| PostgreSQL / S3 / queue / native integration | PASS | Clean Windows and Linux:2 tests,0 skips; isolated migration/transaction/DDL denial/trigram/queue retry and S3/native Sharp |
| Production builds and Chromium E2E | PASS | Linux Chromium153.0.8010.12, SSR availability/noindex, Admin routes, API/worker readiness and graceful shutdown; packaged non-root image starts also passed |
| Formatting, source preservation, dependency audit | PASS | Prettier,85 protected inputs and1785 local links at initial final checkpoint, final audit0 advisories |
| Spike removal and clean final full gate | PASS | Complete spike removal, clean Windows and uncached Linux installs; full gate passed again with Compose service DNS and final supervisor fix at15:49 UTC |
| CI wrapper | PASS for implemented scope | Pinned Actions, contents:read, no production secrets/deploy; identical portable full gate passed on Compose network; hosted Actions execution was not performed |

## Scope and risks

No Product/SKU/Pricing/Inventory tables, business routes, staff/customer sessions, auth, payment capture, search projection, upload workflow or transactional Outbox implementation is included. A pg-boss technical retry proves queue compatibility only. PostgreSQL/queue schemas are prepared by a migration account, not application startup.

Technical Storefront/Admin pages are explicitly noindex and are not approved production UI. Approved final design sources remain unavailable. Production S3 procurement, Iranian network reachability, backups/recovery, load/SLO tests and auth/business security remain later gates. See [ADR conformance](architecture-conformance-phase-04.md) and [dependency review](../security/dependency-baseline.md).


## Executed final workflow and artifacts

After deleting all five labeled disposable spike containers and the entire .phase04-spike directory, removed node_modules from root and all six workspaces and ran pnpm install --frozen-lockfile. Windows passed contracts:check, lint, typecheck, test, test:integration, build, format:check, audit, db:migrate, db:status and source validation. Linux's uncached Docker build installed the same lockfile from an empty dependency/store layer and built all apps. The final validation target then passed pnpm check, including pinned Chromium153.0.8010.12. A final supervisor regression added the11th unit/tooling/component test, passing on Windows and in the complete Linux gate; total13 Node tests including the2 integration tests,0 skips.

The final Docker validation uses the Compose service network, with postgres/postgres-test on5432 and s3 on3900. Host services remain loopback-only on57542/57543/53900. This avoids depending on a host gateway reaching loopback-bound ports on a Linux CI runner. The Node runtime remains24.21.0 even in the browser image. Both API and worker emitted graceful Shutdown events after E2E.

Built backend, storefront and admin Docker targets and started all four processes. API and worker used the exact same backend image; readiness passed for both. Standalone Storefront returned actual server-rendered availability, and the static Admin artifact served/proxied the technical health read. All images ran as node; the packaged backend contained neither test fixtures, .local credentials nor the TypeScript compiler. Tests used local development infrastructure configuration; no production TLS handshake, deployment or hosting approval is claimed. Those temporary artifact containers were stopped and removed. The final local Compose services/volumes and ignored private .local configuration remain available for development.

The [final checkpoint](phase-04-final-checkpoint.json) records the lockfile/source hashes and result summary. The [final audit](phase-04-final-audit.json) reports zero advisories. Source validation additionally checks Git's clean filter produces the exact protected bytes; .gitattributes preserves historical documentation/reference line endings. Existing CRLF is recognized as a line terminator while the normal trailing-space checks stay active ([Git whitespace semantics](https://git-scm.com/docs/git-config#Documentation/git-config.txt-corewhitespace)).

## Final disposition

Phase04: PASS. Architecture conformance: PASS for implemented foundation; deferred business ADR behavior remains explicitly NOT YET IMPLEMENTED. Phase05 technical entry: PASS — First Production Vertical Slice: Admin → Catalog → Publish → Storefront. Approved final visual assets are still absent, so pixel-level Storefront/Admin implementation remains gated. This result does not authorize silently inventing UI, regulated policy, production operations or Payment/Checkout behavior.

Violations review: no commerce domain feature, Product CRUD, fake Product API, mock commerce data, invented final Storefront UI, invented Admin product UI or Marketplace architecture was introduced. No original ADR family changed. No Git commit, reset, remote change or production deployment was performed.

The earlier auto-review quota rejection prevented one audit-archival attempt; after the user's resumption and quota reset, the audit and final gates ran successfully. Windows subprocess EPERM and Docker being stopped were environment failures resolved by authorized execution/startup. Real compatibility/source-integration defects and their corrections remain documented in the matrix; they were not hidden with compiler or peer-check suppression.
