"""Phase 12 Brand facet/filter scope and preservation gate."""
from pathlib import Path
import json
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASELINE = "5d8b46f"
ALLOWED = {
    "README.md",
    "docs/project-status.md",
    "docs/implementation/design-implementation-plan.md",
    "docs/implementation/phase-12-brand-facet-filter.md",
    "docs/testing/phase-12-validation.md",
    "scripts/README.md",
    "scripts/validate-phase12.py",
    "scripts/foundation/test-storefront-shell.mjs",
    "scripts/foundation/test-storefront-search.mjs",
    "apps/api/src/http/commerce.ts",
    "apps/api/src/modules/catalog/reads.ts",
    "apps/api/src/modules/search/application.ts",
    "apps/api/src/test/integration/product-slice.test.ts",
    "apps/api/src/workflows/storefront.ts",
    "apps/storefront/app/[...segments]/page.tsx",
    "apps/storefront/app/layout.tsx",
    "apps/storefront/app/search/page.tsx",
    "apps/storefront/src/CommerceDocument.tsx",
    "apps/storefront/src/search/SearchResults.tsx",
    "apps/storefront/src/product-discovery/BrandFacet.tsx",
    "apps/storefront/src/product-discovery/brand-facet.css",
    "apps/storefront/test/plp.test.tsx",
    "apps/storefront/test/product-discovery.fixture.tsx",
    "apps/storefront/test/search.test.tsx",
    "apps/storefront/test/shell.fixture.tsx",
    "apps/storefront/test/ui.test.ts",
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
        "apps/api/src/modules/pricing", "apps/api/src/modules/inventory",
        "apps/api/src/modules/seo/application.ts",
        "apps/storefront/src/pdp", "apps/storefront/src/home",
        "apps/storefront/src/shell",
        "apps/storefront/src/product-discovery/ProductCard.tsx",
        "apps/storefront/src/product-discovery/DiscoverySort.tsx",
        "apps/storefront/src/product-discovery/money.ts",
        "apps/storefront/app/robots.txt", "apps/storefront/app/sitemap.xml",
        "apps/storefront/app/sitemaps",
    ]
    drift = git("diff", "--name-only", BASELINE, "--", *frozen).decode().strip()
    assert not drift, "Frozen surface drift: " + drift


    catalog = read("apps/api/src/modules/catalog/reads.ts")
    search = read("apps/api/src/modules/search/application.ts")
    workflow = read("apps/api/src/workflows/storefront.ts")
    category_route = read("apps/storefront/app/[...segments]/page.tsx")
    search_route = read("apps/storefront/app/search/page.tsx")
    facet = read("apps/storefront/src/product-discovery/BrandFacet.tsx")
    category_ui = read("apps/storefront/src/CommerceDocument.tsx")
    search_ui = read("apps/storefront/src/search/SearchResults.tsx")
    integration = read("apps/api/src/test/integration/product-slice.test.ts")
    shell_browser = read("scripts/foundation/test-storefront-shell.mjs")
    search_browser = read("scripts/foundation/test-storefront-search.mjs")

    assert "brandId?: string" in catalog
    assert "const baseWhere" in catalog and "const where = brandId" in catalog
    assert "group by p.brand_id" in catalog
    assert "limit 101" in catalog
    assert "brandCounts" in catalog

    assert "brandId?: string" in search
    assert "const basePredicate" in search and "const predicate = brandId" in search
    assert "group by p.brand_id" in search
    assert "brandCounts" in search

    assert "async function selectedBrand" in workflow
    assert "brand.status !== 'active'" in workflow
    assert "async function brandFacet" in workflow
    assert "countById.get(brandId) ?? 0" in workflow
    assert "item.count > 0 || item.brandId === selected?.id" in workflow
    assert "brandFacet:" in workflow

    document = json.loads(read("packages/api-contracts/openapi.json"))
    for path in [
        "/api/v1/storefront/categories/{id}/page",
        "/api/v1/storefront/search/products",
    ]:
        params = document["paths"][path]["get"]["parameters"]
        brand = next(item for item in params if item["name"] == "brandId")
        assert brand["schema"]["format"] == "uuid"
    brand_schema = document["components"]["schemas"]["BrandFacet"]
    assert brand_schema["properties"]["values"]["maxItems"] == 100


    assert "brandId" in category_route
    assert "route.kind === 'brand' && hasBrand" in category_route
    assert "brandId" in search_route
    assert "rawBrandId" in category_route and "rawBrandId" in search_route

    assert "<details" in facet and "<summary>" in facet
    assert 'aria-label="فیلتر برند"' in facet
    assert "حذف فیلتر برند" in facet
    assert '"use client"' not in facet
    assert "BrandFacet" in category_ui and "BrandFacet" in search_ui
    assert "محصولی با این برند در دسته‌بندی پیدا نشد" in category_ui
    assert "با فیلتر برند فعلی" in search_ui

    for required in [
        "categoryFacet",
        "categoryEmptyBrand",
        "searchEmptyBrand",
        "count: 24",
        "count: 0",
    ]:
        assert required in integration, required

    for required in [
        "facetBrandId",
        "/category/?brandId=",
        "حذف فیلتر برند",
        "meta[name=robots]",
    ]:
        assert required in shell_browser, required
    for required in [
        "emptyBrandId",
        "brandId=",
        "برند بدون نتیجه",
        "با فیلتر برند فعلی",
    ]:
        assert required in search_browser, required

    for forbidden in ["availability", "attributeValueIds", "discount", "priceRange"]:
        assert forbidden not in facet

    for name in [
        "docs/implementation/phase-12-brand-facet-filter.md",
        "docs/testing/phase-12-validation.md",
    ]:
        assert (ROOT / name).exists() and read(name).strip()

    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(
        f"PASS: Phase 12 scope; {len(changed)} changed paths; "
        "dependencies/migrations/Admin/commercial authority/SEO sitemap frozen."
    )
    print(
        "PASS: single-select Brand filter for Category/Search with disjunctive counts, "
        "selected-zero recovery, SSR URL state and noindex guards."
    )
    print(
        "LIMIT: multi-select, availability/attribute/discount facets, indexable faceted landings "
        "and production-scale facet cache/SLO remain gated."
    )


if __name__ == "__main__":
    main()
