"""Phase 08 server-side Product Discovery price-sorting scope/preservation gate."""
from pathlib import Path
import json
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASELINE = "a5d5a41"
ALLOWED = {
    "README.md",
    "docs/project-status.md",
    "docs/implementation/design-implementation-plan.md",
    "docs/implementation/phase-08-discovery-sorting.md",
    "docs/testing/phase-08-validation.md",
    "scripts/README.md",
    "scripts/validate-phase08.py",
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
    "apps/storefront/src/product-discovery/DiscoverySort.tsx",
    "apps/storefront/src/product-discovery/discovery-sort.css",
    "apps/storefront/src/search/SearchResults.tsx",
    "apps/storefront/test/plp.test.tsx",
    "apps/storefront/test/search.test.tsx",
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
        "apps/admin", "apps/api/migrations", "apps/storefront/src/pdp",
        "apps/storefront/src/home", "apps/storefront/src/shell",
        "apps/storefront/src/product-discovery/ProductCard.tsx",
        "apps/storefront/src/product-discovery/money.ts",
        "apps/storefront/src/product-discovery/product-card.css",
    ]
    drift = git("diff", "--name-only", BASELINE, "--", *frozen).decode().strip()
    assert not drift, "Frozen surface drift: " + drift

    catalog = read("apps/api/src/modules/catalog/reads.ts")
    search = read("apps/api/src/modules/search/application.ts")
    workflow = read("apps/api/src/workflows/storefront.ts")
    http = read("apps/api/src/http/commerce.ts")
    category_page = read("apps/storefront/app/[...segments]/page.tsx")
    search_page = read("apps/storefront/app/search/page.tsx")
    category_ui = read("apps/storefront/src/CommerceDocument.tsx")
    search_ui = read("apps/storefront/src/search/SearchResults.tsx")
    sort_ui = read("apps/storefront/src/product-discovery/DiscoverySort.tsx")
    sort_css = read("apps/storefront/src/product-discovery/discovery-sort.css")
    integration = read("apps/api/src/test/integration/product-slice.test.ts")
    shell_browser = read("scripts/foundation/test-storefront-shell.mjs")
    search_browser = read("scripts/foundation/test-storefront-search.mjs")

    for source in (catalog, search):
        assert "sort?: 'priceAsc' | 'priceDesc'" in source
        assert "select min(pp.selling_minor) sort_price" in source
        assert "s.status='enabled'" in source
        assert "asc nulls last" in source and "desc nulls last" in source
    assert "p.updated_at desc,p.id desc" in catalog
    assert "ts_rank_cd" in search and "prefixPattern" in search

    assert "seo.indexable = false" in workflow
    assert "seo.canonicalPath += '?sort=' + sort" in workflow
    assert "query['sort'] as 'priceAsc' | 'priceDesc' | undefined" in http

    document = json.loads(read("packages/api-contracts/openapi.json"))
    for path in [
        "/api/v1/storefront/categories/{id}/page",
        "/api/v1/storefront/search/products",
    ]:
        params = document["paths"][path]["get"]["parameters"]
        sort = next(item for item in params if item["name"] == "sort")
        assert sort["schema"]["enum"] == ["priceAsc", "priceDesc"]

    assert "['page', 'selectedSkuId', 'sort']" in category_page
    assert "hasPage || hasSort" in category_page
    assert "rawSort !== 'priceAsc'" in category_page and "rawSort !== 'priceDesc'" in category_page
    assert "['q', 'page', 'sort']" in search_page
    assert "rawSort !== 'priceAsc'" in search_page and "rawSort !== 'priceDesc'" in search_page

    assert "DiscoverySort" in category_ui and "DiscoverySort" in search_ui
    assert "categoryStateHref" in category_ui and "searchStateHref" in search_ui
    assert '"use client"' not in sort_ui
    assert "<a" in sort_ui and 'aria-current="true"' in sort_ui

    assert not re.search(r"#[0-9a-fA-F]{3,8}\b|\brgba?\(", sort_css), "Palette fork"
    assert "@media" not in sort_css
    assert "var(--control-min-block-size)" in sort_css

    for required in [
        "categoryPriceAsc", "categoryPriceDesc", "searchPriceAsc", "searchPriceDesc",
        "?sort=invalid", "highestPricedProductId",
    ]:
        assert required in integration, required
    assert "/category/?sort=priceAsc" in shell_browser
    assert "meta[name=robots]" in shell_browser
    assert "sort=priceDesc&page=2" in search_browser
    assert "sort=invalid" in search_browser

    for forbidden in ["availability", "brandId", "attributeValueIds", "discount"]:
        assert forbidden not in sort_ui
    assert "جدیدترین" not in sort_ui

    for name in [
        "docs/implementation/phase-08-discovery-sorting.md",
        "docs/testing/phase-08-validation.md",
    ]:
        assert (ROOT / name).exists() and read(name).strip()

    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(f"PASS: Phase 08 scope; {len(changed)} changed paths; dependencies/migrations/Admin/core ProductCard frozen.")
    print("PASS: authoritative server-side priceAsc/priceDesc for Category and Search with SSR URL state and SEO guards.")
    print("LIMIT: facets/filters, newest semantics, discount merchandising, Cart/Checkout and production-scale sort SLO remain gated.")


if __name__ == "__main__":
    main()
