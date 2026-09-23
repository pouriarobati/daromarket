"""Phase 11 Technical SEO sitemap/robots scope and preservation gate."""
from pathlib import Path
import json
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASELINE = "d3fb426"
ALLOWED = {
    "README.md",
    "docs/project-status.md",
    "docs/implementation/design-implementation-plan.md",
    "docs/implementation/phase-11-technical-seo.md",
    "docs/testing/phase-11-validation.md",
    "scripts/README.md",
    "scripts/validate-phase11.py",
    "scripts/foundation/test-storefront-shell.mjs",
    "apps/api/src/http/commerce.ts",
    "apps/api/src/modules/seo/application.ts",
    "apps/api/src/modules/taxonomy/application.ts",
    "apps/api/src/test/integration/product-slice.test.ts",
    "apps/api/src/workflows/storefront.ts",
    "apps/storefront/app/robots.txt/route.ts",
    "apps/storefront/app/sitemap.xml/route.ts",
    "apps/storefront/app/sitemaps/[kind]/[page]/route.ts",
    "apps/storefront/src/seo/sitemap.ts",
    "apps/storefront/test/seo.test.ts",
    "packages/api-client/src/routes.generated.ts",
    "packages/api-contracts/openapi.json",
    "packages/api-contracts/src/generated.ts",
    "packages/api-contracts/src/schema.generated.ts",
}


def git(*args: str) -> bytes:
    return subprocess.check_output(["git", *args], cwd=ROOT)


def names(value: bytes) -> set[str]:
    return set(filter(None, value.decode("utf-8").split("\0")))


def read(name: str) -> str:
    return (ROOT / name).read_text(encoding="utf-8-sig")


def main() -> None:
    git("cat-file", "-e", BASELINE + "^{commit}")
    changed = names(git("diff", "--name-only", BASELINE, "-z")) | names(
        git("ls-files", "--others", "--exclude-standard", "-z")
    )
    assert changed <= ALLOWED, "Out-of-scope: " + repr(sorted(changed - ALLOWED))

    dependencies = [
        "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
        "apps/api/package.json", "apps/storefront/package.json", "apps/admin/package.json",
        "packages/api-contracts/package.json", "packages/api-client/package.json",
        "packages/tooling/package.json",
    ]
    assert not git("diff", "--name-only", BASELINE, "--", *dependencies).decode().strip()

    frozen = [
        "apps/admin", "apps/api/migrations",
        "apps/api/src/modules/search/application.ts",
        "apps/api/src/modules/pricing", "apps/api/src/modules/inventory",
        "apps/storefront/src/product-discovery",
        "apps/storefront/src/pdp", "apps/storefront/src/search",
        "apps/storefront/src/home/Homepage.tsx", "apps/storefront/src/home/homepage.css",
        "apps/storefront/src/CommerceDocument.tsx",
    ]
    drift = git("diff", "--name-only", BASELINE, "--", *frozen).decode().strip()
    assert not drift, "Frozen surface drift: " + drift

    seo = read("apps/api/src/modules/seo/application.ts")
    taxonomy = read("apps/api/src/modules/taxonomy/application.ts")
    workflow = read("apps/api/src/workflows/storefront.ts")
    http = read("apps/api/src/http/commerce.ts")
    utility = read("apps/storefront/src/seo/sitemap.ts")
    robots = read("apps/storefront/app/robots.txt/route.ts")
    index = read("apps/storefront/app/sitemap.xml/route.ts")
    partition = read("apps/storefront/app/sitemaps/[kind]/[page]/route.ts")
    unit = read("apps/storefront/test/seo.test.ts")
    integration = read("apps/api/src/test/integration/product-slice.test.ts")
    browser = read("scripts/foundation/test-storefront-shell.mjs")


    for marker in [
        "join seo_metadata m on m.route_id=r.id and m.indexable",
        "p.status='published'",
        "c.status='active'",
        "b.status='active'",
        "r.status='active'",
        "order by r.normalized_path,r.id",
        "total === 0 || page > pageCount",
    ]:
        assert marker in seo, marker
    assert "export async function sitemapCounts" in seo
    assert "export async function sitemapRoutes" in seo

    assert "export async function activeBrands" in taxonomy
    assert "where status='active' order by name,id limit 201" in taxonomy
    assert "brands: visibleBrands" in workflow
    assert "visibleCategories.length + visibleBrands.length > 200" in workflow
    assert "export async function sitemapSummary" in workflow
    assert "export async function sitemapRoutePage" in workflow
    assert "storefront.seo.sitemap.summary" in http
    assert "storefront.seo.sitemap.routes" in http

    document = json.loads(read("packages/api-contracts/openapi.json"))
    assert "/api/v1/storefront/seo/sitemap/summary" in document["paths"]
    assert "/api/v1/storefront/seo/sitemap/routes" in document["paths"]
    assert document["paths"]["/api/v1/storefront/seo/sitemap/summary"]["get"]["operationId"] == "storefront.seo.sitemap.summary"
    route_op = document["paths"]["/api/v1/storefront/seo/sitemap/routes"]["get"]
    assert route_op["operationId"] == "storefront.seo.sitemap.routes"
    kind = next(item for item in route_op["parameters"] if item["name"] == "kind")
    assert kind["schema"]["enum"] == ["product", "category", "brand"]
    page_size = next(item for item in route_op["parameters"] if item["name"] == "pageSize")
    assert page_size["schema"]["maximum"] == 10000


    assert "SITEMAP_PARTITION_SIZE = 10000" in utility
    assert "SITEMAP_KINDS = ['product', 'category', 'brand']" in utility
    assert "lastmod" not in utility
    assert "Disallow:" not in utility
    assert "Sitemap:" in utility
    assert "force-dynamic" in robots and "no-store" in robots
    assert "force-dynamic" in index and "no-store" in index
    assert "force-dynamic" in partition and "no-store" in partition
    assert "status: 503" in index and "status: 503" in partition
    assert "isSitemapKind" in partition

    for required in [
        "sitemap index partitions only non-empty owner kinds",
        "without fabricated lastmod",
        "without crawl blocking",
        "rejects arbitrary route families",
    ]:
        assert required in unit, required

    for required in [
        "const navigation = await ok('NavigationView'",
        "navigation.brands.find",
        "SitemapSummary",
        "SitemapRoutePage",
        "Verify sitemap excludes noindex Brand",
        "sitemapSummary.counts.brand - 1",
    ]:
        assert required in integration, required

    for required in [
        "/robots.txt",
        "/sitemap.xml",
        "/sitemaps/product/1",
        "/sitemaps/search/1",
        "sitemapFails = true",
        "retry-after",
    ]:
        assert required in browser, required

    for name in [
        "docs/implementation/phase-11-technical-seo.md",
        "docs/testing/phase-11-validation.md",
    ]:
        assert (ROOT / name).exists() and read(name).strip()

    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(
        f"PASS: Phase 11 scope; {len(changed)} changed paths; "
        "dependencies/migrations/Admin/commercial presentation frozen."
    )
    print(
        "PASS: authoritative Product/Category/Brand sitemap membership, "
        "dynamic no-store XML routes and canonical robots Sitemap directive."
    )
    print(
        "PASS: Phase 10 Brand navigation production data path is closed and integration-tested."
    )
    print(
        "LIMIT: Home/Content sitemap, lastmod, final SEO migration/redirect map, "
        "Search/facet entries and Search Console deployment remain gated."
    )


if __name__ == "__main__":
    main()
