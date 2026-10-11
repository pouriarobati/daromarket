# Integration closure / provider readiness — 2026-10-11

## Verified and integrated changes

- Home Page production structure, catalog imports, media and taxonomy: commit `c3ef255`; 12 published local homepage sections with source-backed catalog links, collection rows and navigation.
- WordPress blog source preservation and canonical storefront article migration: `f4b9e6c`; canonical migration `0073_wordpress_blog_legacy.js` following `0072_tipax_parcel_dimensions.js`. The previously imported local development archive contains 358 posts. Local test and development migration ledgers were reconciled in a guarded transaction; both normal Kysely migration runs then completed successfully.
- Static Launch Preflight supports separately recorded owner decisions and actual production evidence. `--assert-launchable` remains blocked on all eight Class-D gates. No provider or compliance evidence was fabricated.

## Read-only external shipping check

The local database has Post **active** and Tipax **inactive** in `shipping_provider_service`. A direct, read-only quote request to the configured Tapin V2 Post endpoint and Tapin V4 Tipax endpoint was made with synthetic address/product values. Neither endpoint created a shipment.

**Both requests returned provider status `332`**, and the V4 response explained `توکن مورد نظر یافت نشد.` These observations establish a provider credential / account configuration **blocker**, not successful production availability. Reconfirm merchant authorization, shop ID, service entitlement and environment-specific credentials with Tapin. Never echo API keys in tickets or logs.

The local catalog contains **1,757 SKUs and all 1,757 still lack a positive verified shipping weight**. The historic public imported product list contains no source-backed shipping-weight field. Do not confuse net contents (e.g. 250 ml) with gross shipping weight. Configure supplier/warehouse-confirmed grams using the verified-weight evidence importer; any carrier cost calculation must fail closed for missing weights. No Tipax parcel-config rows exist locally yet: create a shipping method only after confirmed dimensions and service activation.

**Do not enable Tipax, attempt a real registration, or repeat an ambiguous shipment submission** to work around the blocked provider credentials.

## Local payment and commerce evidence

- Provider-independent unit tests: **21 PASS**, covering Tapin quote and weight handling, Tipax V4 quote/register/status, Zibal validation, and local-only simulator guard.
- Local simulation remains restricted to loopback development and its own allowlisted scenarios. Production or remote endpoints do not register local simulator mutations.
- A real paid gateway transaction, refund, delivery/registration flow and staging callback have **not** been certified by mock/unit tests.

## Product presentation evidence (not shipping weights)

The existing versioned Product Presentation enrichment rule engine is canonical; old detached `0050` enrichment worktree migration must not be merged over current `0050` and `0052` migrations.

- Rule engine tests: **13 PASS**.
- Public WooCommerce source inventory: **1,765 products**; exact-source title matches: **1,762**; ambiguous/missing matches: **3** (no forced web assignment).
- Initial controlled dry-run: **11** new presentation updates, all exact-title matched.
- Applied to the **local development database only**, preserving manually curated presentations and skipping unchanged rows; verification: **1,765** products have tags and facts, **9,394** versioned evidence rows, subsequent source-backed dry-run shows **0 changes**.
- The remaining three unmatched public-title cases require human reconciliation. This evidence does not verify actual carrier weights or regulated health claims.

## Production blockers remain active

Owner decisions and technical readiness are tracked independently in `docs/deployment/launch-blockers.json`. The required remaining evidence includes legal/compliance review, source-stock reconciliation, returns/operations runbook acceptance, SEO URL corpus and canonical validation, sensitive content governance, selected infrastructure/load/restore/alert evidence and authenticated WooCommerce order cutover/reconciliation. The WordPress blog snapshot also includes **three source-origin 404 image variants** whose original bytes require recovery or explicitly accepted exceptions before exact media parity can be claimed.

**Status:** Reconciled development implementation and local content; production release remains **BLOCKED** pending real provider credentials, measured weights, content/legal/SEO/infra/operational evidence and staging E2E acceptance.
