"""Phase 09 Brand PLP scope/preservation gate."""
from pathlib import Path
import json
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASELINE = "8f7493e"
ALLOWED = {
    "README.md",
    "docs/project-status.md",
    "docs/implementation/design-implementation-plan.md",
    "docs/implementation/phase-09-brand-plp.md",
    "docs/testing/phase-09-validation.md",
    "scripts/README.md",
    "scripts/validate-phase09.py",
    "scripts/foundation/test-storefront-shell.mjs",
    "apps/api/src/http/commerce.ts",
    "apps/api/src/modules/catalog/reads.ts",
    "apps/api/src/test/integration/product-slice.test.ts",
    "apps/api/src/workflows/storefront.ts",
    "apps/storefront/app/[...segments]/page.tsx",
    "apps/storefront/src/CommerceDocument.tsx",
    "apps/storefront/test/brand.test.tsx",
    "apps/storefront/test/shell.fixture.tsx",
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
        "apps/api/package.json", "apps/storefront/package.json",
        "apps/admin/package.json", "packages/api-contracts/package.json",
        "packages/api-client/package.json", "packages/tooling/package.json",
    ]
    assert not git("diff", "--name-only", BASELINE, "--", *dependencies).decode().strip()

    frozen = [
        "apps/admin", "apps/api/migrations",
        "apps/api/src/modules/search/application.ts",
        "apps/storefront/app/search", "apps/storefront/src/search",
        "apps/storefront/src/pdp", "apps/storefront/src/home",
        "apps/storefront/src/shell",
        "apps/storefront/src/product-discovery/ProductCard.tsx",
        "apps/storefront/src/product-discovery/DiscoverySort.tsx",
        "apps/storefront/src/product-discovery/money.ts",
        "apps/storefront/src/product-discovery/product-card.css",
        "apps/storefront/src/product-discovery/discovery-sort.css",
    ]
    drift = git("diff", "--name-only", BASELINE, "--", *frozen).decode().strip()
    assert not drift, "Frozen surface drift: " + drift

    catalog = read("apps/api/src/modules/catalog/reads.ts")
    workflow = read("apps/api/src/workflows/storefront.ts")
    http = read("apps/api/src/http/commerce.ts")
    route = read("apps/storefront/app/[...segments]/page.tsx")
    ui = read("apps/storefront/src/CommerceDocument.tsx")
    unit = read("apps/storefront/test/brand.test.tsx")
    integration = read("apps/api/src/test/integration/product-slice.test.ts")
    browser = read("scripts/foundation/test-storefront-shell.mjs")

    assert "export async function brandProductIds(" in catalog
    assert "p.status='published' and p.brand_id=${brandId}" in catalog
    assert "sort?: 'priceAsc' | 'priceDesc'" in catalog
    assert "select min(pp.selling_minor) sort_price" in catalog
    assert "s.status='enabled'" in catalog
    assert "p.updated_at desc,p.id desc" in catalog

    assert "export async function brandPage(" in workflow
    assert "getBrand(tx, id)" in workflow
    assert "brand.status !== 'active'" in workflow
    assert "ownerRoute(tx, 'brand', id)" in workflow
    assert "catalog.brandProductIds(tx, id, page, pageSize, sort)" in workflow
    assert "facets: []" in workflow
    assert "seo.indexable = false" in workflow

    assert "op === 'storefront.brand'" in http
    assert "storefront.brandPage(" in http
    assert "route.kind === 'category' ? 'storefront.category' : 'storefront.brand'" in route
    assert "hasPage || hasSort" in route
    assert "'selectedSkuId', 'sort'" in route

    document = json.loads(read("packages/api-contracts/openapi.json"))
    path = "/api/v1/storefront/brands/{id}/page"
    assert document["paths"][path]["get"]["operationId"] == "storefront.brand"
    params = document["paths"][path]["get"]["parameters"]
    sort = next(item for item in params if item["name"] == "sort")
    assert sort["schema"]["enum"] == ["priceAsc", "priceDesc"]
    response = document["paths"][path]["get"]["responses"]["200"]
    assert response["content"]["application/json"]["schema"]["$ref"] == "#/components/schemas/BrandPage"
    schema = document["components"]["schemas"]["BrandPage"]
    assert schema["required"] == ["items", "pageInfo", "evaluatedAt", "facets", "brand", "seo"]
    assert "breadcrumb" not in schema["properties"]

    assert "export function BrandContent(" in ui
    assert "data.brand.name" in ui
    assert "هنوز محصول منتشرشده‌ای برای این برند وجود ندارد" in ui
    assert "DiscoverySort" in ui
    assert "listingStateHref" in ui

    for required in [
        "Brand PLP renders authoritative identity",
        "Brand price sort preserves listing URL state",
        "Brand empty state is explicit",
    ]:
        assert required in unit, required

    for required in [
        "const brandPage = await ok('BrandPage'",
        "brandPage.items.length, 24",
        "brandPage.pageInfo.total, 24",
        "Brand PLP SQL count must remain bounded",
        "brandPriceAsc", "brandPriceDesc",
        "brandUrl + '?sort=invalid'",
    ]:
        assert required in integration, required

    for required in [
        "path === '/brand/'",
        "/brands/brand/page",
        "برند آزمایشی",
        "/brand/?sort=priceAsc",
        "/brand/?sort=priceDesc&page=2",
        "meta[name=robots]",
    ]:
        assert required in browser, required

    for forbidden in ["brand logo", "sponsored", "bestseller", "پرفروش"]:
        assert forbidden.lower() not in ui.lower()

    for name in [
        "docs/implementation/phase-09-brand-plp.md",
        "docs/testing/phase-09-validation.md",
    ]:
        assert (ROOT / name).exists() and read(name).strip()

    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(
        f"PASS: Phase 09 scope; {len(changed)} changed paths; "
        "dependencies/migrations/Admin/Search/ProductCard core frozen."
    )
    print(
        "PASS: Brand route -> authoritative server Brand PLP with pagination, "
        "Phase 08 price sort and SEO guards."
    )
    print(
        "LIMIT: Brand facets, logo/editorial merchandising, Cart/Checkout "
        "and production-scale SLO remain gated."
    )


if __name__ == "__main__":
    main()
