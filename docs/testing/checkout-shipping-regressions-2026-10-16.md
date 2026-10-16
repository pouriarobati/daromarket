# Checkout shipping availability and stale-quote regression — 2026-10-16

**Scope:** fresh, owned checkout attempts on the isolated test database. No external Tapin, Tipax, Zibal or DigiPay request, and no Production/WordPress mutation.

## Previous state

The existing Checkout Recovery Proof implementation already provides a random, hashed, expiring, individually revocable proof. The 34-scenario integration suite checks fresh anonymous-cart ownership, a committed order result, proof invalidity/expiry/revocation, and a configured static zero-price shipping method. Five upstream commits released on 2026-10-16 further improved Checkout client recovery handling, Shipping error messaging and Admin shipping controls. These changes were retained rather than reimplemented.

## Regression added

The real API test `apps/api/src/test/integration/product-slice.test.ts` now uses the fixture's newly created checkout, Method, Zone and Rate to assert:

1. A disabled shipping **Method** disappears from `GET /shipping-options` for an owned attempt and a previously offered `POST /shipping-selection` returns HTTP **404**.
2. A disabled shipping **Rate** likewise disappears and cannot be selected from a cached quote (HTTP **404**).
3. A changed static shipping amount must reject the old `quotedAmountIrr` with HTTP **412**. The server must not silently accept a new cost.
4. After re-enabling the Method/Rate and restoring the original price, the standard checkout selection and committed order flow continues.

These checks **passed without changing shipping application code**. The backend already enforced publication state and expected amount; this was a missing negative regression gate rather than a confirmed current logic bug.

## Evidence and release boundaries

- Docker PostgreSQL 18 development/test, pg_trgm and pg-boss schema ready.
- `pnpm test:integration`: **34/34 PASS**, plus isolated clean/partial/repeated migration and runtime-role validation PASS.
- `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`: **PASS**. Seven pre-existing files from concurrent upstream Checkout/Admin/Sticky Basket commits required formatting-only normalization; no business logic was changed in those files.
- `node scripts/foundation/run.mjs test:e2e --channel=chrome`: **PASS**, including real local Admin-to-publication-to-Storefront path. This does not exercise the live external shipping/payment providers.
- Local fixture configuration is gitignored; no credential contents, Cookie values or provider tokens were committed.
- This does **not** validate a live Tapin/Tipax provider failure, shipping coverage by city, guest Recovery TTL ownership policy, Zibal/DigiPay callback/refund reconciliation or exposure revocation in Production. DM-FIX-04, DM-FIX-05 and DM-SEC-08 remain **release-blocked** until the Product/Support/Security/Operations approvals and provider-specific tests are complete.

The worktree must be rebased on current `origin/main`, promoted by fast-forward merge to `D:\Daromarket\main`, pushed only from that local main, and the separate preview updated and verified before worktree cleanup per `docs/operations/git-workflow.md`.
