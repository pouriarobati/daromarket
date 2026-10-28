# daromarket.ir — Hamravesh Iran public preview (proposed; not deployed)

This plan records the owner's choice: a publicly reachable trial storefront under `https://daromarket.ir`, hosted in an Iranian Hamravesh datacenter, **excluded from Google indexing**. No purchase, DNS update, production deployment, or GitHub push is authorized by this document.

## Storefront configuration

Set explicitly in both the deployment build and runtime environment:

- `DARO_ENV=production`
- `DARO_PUBLIC_ORIGIN=https://daromarket.ir`
- `DARO_STOREFRONT_RENDER_MODE=server`
- `DARO_STOREFRONT_INDEXABLE=false`
- `DARO_API_ORIGIN`, `DARO_MEDIA_ORIGIN`: use verified deployment origins, not localhost.
- `DARO_STOREFRONT_TRUST_PROXY_CIDRS`: only actual ingress proxy networks.

With indexing disabled the Storefront proxy sets `X-Robots-Tag: noindex, nofollow`, and route metadata is non-indexable where configured. The preview's `robots.txt` **allows crawling without advertising a sitemap** so Googlebot can see the noindex response. Do not use `Disallow: /` in place of noindex: robots-blocked pages may still appear as bare URLs. Keep the domain out of Search Console sitemap submissions until publication is authorized. This control is not access control; the site remains public to anyone with the URL.

Before DNS or public cutover, verify homepage, PDP, PLP, category, blog and search headers, including:
`curl.exe -I https://daromarket.ir/` (must contain `X-Robots-Tag: noindex`),
`curl.exe https://daromarket.ir/robots.txt` (must allow crawling),
and rendered page metadata. Confirm HTTP->HTTPS, TLS renewal, correct canonical origin, image URLs and no accidental indexability. Allow time for Google to crawl any already-discovered URLs before trusting noindex for existing search results.

## Proposed minimal Hamravesh topology

- Darkube storefront container (Next.js) behind HTTPS ingress.
- Darkube API/worker deployment (NestJS, outbox/pg-boss) and static Admin, with private API/DB/Redis access and protected Admin authorization.
- PostgreSQL and Redis: start with measured small resources; compare managed PostgreSQL/PITR against a persistent Darkube database with scheduled, restore-tested backups before choosing.
- Durable S3-compatible storage for product/category/banner uploads and optionally backups. Compare Hamravesh Object Storage with a managed MinIO app plus persistent disk/backup; neither is equivalent to a CDN.
- Minimum operational safeguards: health probes, request/error logging, monitoring, backups tested by restore, secret storage, and a release rollback procedure.
- No dedicated GitLab runner or GitHub Actions is mandatory for initial manually approved releases; choose CI/CD after costing the Darkube build service.

## Before any purchase or deployment

1. Obtain the official Hamravesh console quote for each container, PostgreSQL, Redis, persistent disks, backups, object storage and outbound traffic; include taxes where applicable.
2. Confirm the Hamravesh account, Iran region, domain ownership and DNS control with the owner.
3. Check API, queue/worker, payment, Tapin and SMS integration readiness; keep real-money and provider calls disabled until expressly authorized.
4. Complete deployment-specific environment/secret review and data-migration plan, including catalog images and database backup/restore.
5. Obtain explicit owner approval for the total recurring cost and **separate approval to modify DNS/publish**.

Official references: https://hamravesh.com/darkube , https://hamravesh.com/managed-database , https://hamravesh.com/object-storage and https://developers.google.com/search/docs/crawling-indexing/block-indexing .
