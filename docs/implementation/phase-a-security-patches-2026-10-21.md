# Phase A ? approved dependency security patches

Date: 2026-10-21. The owner explicitly approved a bounded security update after the Phase A audit gate reported six advisories (one high, four moderate, one low).

Exact changes: Admin Vite 8.3.2 to 8.3.3; API sanitize-html 2.17.7 to 2.18.0. Their lockfile integrity/resolution entries and the existing React plugin peer snapshot are updated. Node 24.21.0, pnpm 12.3.4, TypeScript 6.0.3 and the architecture remain unchanged. No new package, suppression or audit exception was introduced.

A frozen installation succeeds and pnpm audit reports no known vulnerabilities after these updates. This is the registry result at validation time, not a claim of absence of all vulnerabilities. Full application/test compatibility is validated on the combined Phase A branch before integration; see [Phase A record](phase-a-reliability-2026-10-21.md).
