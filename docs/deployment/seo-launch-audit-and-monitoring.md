# Daromarket SEO launch audit & daily technical monitoring

**Status:** Implemented audit tool; daily schedule is **disabled until production cutover**. This is not evidence of production SEO readiness or Google indexing.

## Scope / ownership

The first-party, read-only monitor samples public SSR HTML, sitewide robots, sitemap index and bounded sitemap partitions, title/canonical/noindex/HTTP status and direct pagination. It does not inspect private admin endpoints, use credentials, modify database records, load scripts, follow external links or perform an unrestricted crawl. It reports the sampled scope and caps rather than implying full coverage.

Google Search Console, Google Analytics 4 and Windsor.ai are **not connected or provisioned**. This monitor cannot supply Google index coverage, ranking, impressions, clicks, organic conversions or user/session attribution. Keep SEO migration blockers `Q-SEO-01` and `Q-SEO-02` open until the separate migration and cutover evidence is accepted.

## Local validation

```bash
node --test scripts/foundation/seo-launch-audit.test.mjs
pnpm seo:audit -- --origin http://localhost:3000 --mode preview
```

Reports are stored under `.local/seo-audit/latest.json` (ignored by Git). Preview mode accepts only local loopback and expects robots to block crawlers; warnings about preview indexability must be examined but are not equivalent to a live-site SEO failure. An absent local database can cause real 5xx/sitemap failures. Tests with controlled HTTP responses establish the audit contract independently.

For a live **read-only manual check after cutover**:

```bash
pnpm seo:audit -- --origin https://YOUR-LIVE-DOMAIN --mode production
```

Production mode requires HTTPS and refuses off-origin sitemap targets. Do **not** point the monitor at the existing legacy site and interpret differences as new Daromarket failures before a deliberate cutover.

Exit statuses: `0` = no critical findings (warnings may exist); `1` = critical audit findings; `2` = invalid execution/configuration. JSON contains request sample counts, timestamp, issue codes and bounded URL examples. The HTML audit is a **sample**: it checks JSON-LD JSON syntax on sampled pages, not semantic Schema.org correctness or Google's Rich Results eligibility, nor every sitemap URL, redirect or metadata item.

## Before launch: gates and baseline

1. Preserve a versioned snapshot of the **legacy** URL corpus, redirects, high-value landings and existing canonical policy. The prior 17 sitemaps / 2,515 URLs are historical inventory, **not a fresh count of production indexable pages**.
2. Confirm the deployment's canonical public origin, complete SEO redirect map and approved sitemap/robots policies; maintain the `Q-SEO-01` / `Q-SEO-02` gates.
3. Run `pnpm production:smoke` with its separate explicit production confirmation contract and run this SEO audit in production mode **only after** publishing the new site.
4. Review sampled pages across Home, Product, Category, Brand and Blog, including direct `?page=2` SSR and crawlable links. Inspect structured data with separate validation; this sampler alone does not validate JSON-LD.
5. Store initial post-launch report in an approved operations location without secrets or personal data.

## Daily GitHub Actions monitor (opt-in)

Workflow: `.github/workflows/seo-technical-monitor.yml`. A cron trigger exists but the **job is skipped by default**.

**Only after production cutover and owner's authorization**, set **repository-level Actions variables**:

- `DARO_SEO_MONITOR_ENABLED=true`
- `DARO_SEO_MONITOR_ORIGIN=https://the-final-live-host`

Use **Settings → Secrets and variables → Actions → Variables** in the repository where scheduled workflows execute. No secrets or third-party analytics tokens are required. The job runs daily at 04:15 UTC; GitHub's actual schedule may be delayed. Every enabled run writes a concise GitHub Actions **Job Summary** and retains its JSON artifact for 14 days. Critical findings fail the workflow. Enable GitHub Actions failure notifications in your GitHub notification settings if email alerts are wanted; no SMS/email push service is part of this implementation. No production auto-fixes or deployments are made.

To disable immediately set `DARO_SEO_MONITOR_ENABLED=false` (or remove it). The scheduled workflow then skips all jobs. Avoid duplicate monitors across mirrored repositories: **enable only one GitHub repository**.

## Coverage and expansion

- **Already implemented here:** public availability, robots, index and bounded sitemap partition checks; canonical/noindex/title SSR sampling; self-canonical for paginated samples; severity summary; safe same-origin limits.
- **Existing observability layer:** API readiness, request 5xx/p95, worker and queue health according to `docs/deployment/observability-policy.json`. This SEO audit complements rather than replaces those signals.
- **Still required before production readiness:** full SEO migration/redirect corpus comparison, JSON-LD schema validation, a Core Web Vitals baseline and real device measurement, final indexability policy, business/launch owner sign-off, monitoring destination/alert ownership.
- **Future optional:** Search Console, GA4 and Windsor.ai integration, with privacy/consent, permissions, data retention and costs reviewed separately.

## Operational cost

Script has no new third-party subscription or external paid API. Enabled GitHub Actions scheduling consumes whatever runner/storage allowances apply to the account/repository and its artifact retention; hosting, network and separately procured alerting/observability remain independent operational expenses. The audit can alternatively run from an existing trusted production cron machine without GitHub-hosted minutes. No dedicated dashboard SaaS is needed; GitHub Actions run list, summary and artifacts are the first dashboard.
