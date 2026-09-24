# Pre-production decisions

Status: Pending decisions that do not block current feature/UI development but must be resolved before production launch.

## PP-WEB-01 — Storefront Homepage rendering and cache strategy

**Status:** Pending

**Current implementation:** `apps/storefront/app/page.tsx` uses `export const dynamic = 'force-dynamic'` and performs a server-side `storefront.home` request for every Homepage render.

**Decision required before production:** choose and validate the production rendering/cache policy for the Homepage. Explicitly compare per-request dynamic SSR against server-rendered caching with controlled revalidation/invalidation.

**Must decide:**
- Whether `force-dynamic` remains in production.
- Cache scope for published Home Template and resolved merchandising sections.
- Invalidation behavior after Admin Home Template publish.
- Freshness policy for Product Collections, price and availability shown on Home.
- Stale-content behavior when API/DB dependencies are degraded.
- Interaction with user-specific surfaces such as cart/account/personalization.
- SEO/crawlability, TTFB, LCP, cache hit rate and operational observability acceptance criteria.

**Constraint:** Do not move Homepage content to client-only rendering merely to expose API calls in browser DevTools. Initial indexable Homepage content must remain server-renderable.

**Owner:** Technical/Product architecture review before production readiness sign-off.
