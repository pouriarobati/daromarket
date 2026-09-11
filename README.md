# Daromarket

## Project

Daromarket next-generation commerce platform. The existing production website is [daromarket.com](https://daromarket.com/).

## Current phase

Phase 02 — Technology Stack, Software Architecture & ADRs, with architectural review and contract hardening. The approved core and corrected contracts define the next-phase baseline while preserving discovery/business/design gaps. This repository contains documentation, reference evidence and offline discovery/validation utilities only. Exact dependency pins require the Phase 04 compatibility spike before feature development. See project status for validation and phase completion.

## Product direction

The future system will consist of a Daromarket-owned Storefront, Backend/API, commerce domain model, and Admin/Backoffice. An off-the-shelf commerce backend or CMS must not become the authoritative system. The [selected baseline](docs/architecture/technology-stack.md) uses separate Storefront/Admin/API apps around a modular monolith; [target architecture](docs/architecture/target-architecture.md) explains the boundaries.

## Source of Truth

Resolve project questions using this hierarchy:

1. Approved project decisions.
2. Approved final design assets for visual UI.
3. Documented business requirements.
4. Observed existing Daromarket behavior.
5. Explicit assumptions.

See the [design policy](docs/design/source-of-truth.md). No approved final design assets have been supplied. Current-site observations are documented separately from proposed future requirements and explicit assumptions.

## Documentation

- [Project status](docs/project-status.md)
- [Current-state summary](docs/current-state.md), [business capabilities](docs/business-capabilities.md), and [requirements traceability](docs/requirements/traceability.md)
- [Architecture](docs/architecture/README.md) and [decisions](docs/decisions/README.md)
- [Design manifest](docs/design/design-manifest.md) and [coverage](docs/design/coverage.md)
- [Discovery](docs/discovery/README.md) and [requirements](docs/requirements/README.md)
- [SEO](docs/seo/README.md) and [testing](docs/testing/README.md)
- [Design references](references/design/README.md), [current-site references](references/current-site/README.md), and [external references](references/external/README.md)
- [Agent instructions](AGENTS.md) and [scripts](scripts/README.md)

## Status

Application implementation has not started. Next: [Phase 03 — Detailed Domain Model, Database Schema & API Contracts](docs/architecture/phase-03-input.md). The [open-question impact register](docs/architecture/open-question-impact.md) identifies dependent design gates. See [Phase 02 validation](docs/testing/phase-02-validation.md) for architecture checks and [Phase 01 validation](docs/testing/phase-01-validation.md) for preserved discovery limits.
