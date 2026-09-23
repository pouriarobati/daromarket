"""Phase 07 supported public Product Search scope/preservation gate."""
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASELINE = "9ace7c8"
ALLOWED = {
    "README.md",
    "docs/project-status.md",
    "docs/implementation/design-implementation-plan.md",
    "docs/implementation/phase-07-public-search.md",
    "docs/testing/phase-07-validation.md",
    "scripts/README.md",
    "scripts/validate-phase07.py",
    "scripts/foundation/test-storefront-search.mjs",
    "scripts/foundation/e2e.mjs",
    "apps/api/migrations/0006_public_search.js",
    "apps/api/src/http/commerce.ts",
    "apps/api/src/modules/search/application.ts",
    "apps/api/src/test/integration/product-slice.test.ts",
    "apps/api/src/test/unit/commerce.test.ts",
    "apps/api/src/workflows/storefront.ts",
    "apps/storefront/app/layout.tsx",
    "apps/storefront/app/search/page.tsx",
    "apps/storefront/src/search/SearchResults.tsx",
    "apps/storefront/src/search/search.css",
    "apps/storefront/src/shell/StorefrontShell.tsx",
    "apps/storefront/src/shell/shell.css",
    "apps/storefront/test/search.test.tsx",
    "apps/storefront/test/shell.test.ts",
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

    dependency_paths = [
        "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
        "apps/api/package.json", "apps/storefront/package.json", "apps/admin/package.json",
        "packages/api-contracts/package.json", "packages/api-client/package.json",
        "packages/tooling/package.json",
    ]
    assert not git("diff", "--name-only", BASELINE, "--", *dependency_paths).decode().strip()

    frozen = [
        "apps/admin",
        "apps/storefront/app/[...segments]/page.tsx",
        "apps/storefront/src/CommerceDocument.tsx",
        "apps/storefront/src/product-discovery",
        "apps/storefront/src/plp",
        "apps/storefront/src/pdp",
        "apps/storefront/src/home",
    ]
    frozen_diff = git("diff", "--name-only", BASELINE, "--", *frozen).decode().strip()
    assert not frozen_diff, "Completed surface drift: " + frozen_diff

    migration_changes = sorted(
        path for path in changed if path.startswith("apps/api/migrations/")
    )
    assert migration_changes == ["apps/api/migrations/0006_public_search.js"], migration_changes

    search = read("apps/api/src/modules/search/application.ts")
    workflow = read("apps/api/src/workflows/storefront.ts")
    http = read("apps/api/src/http/commerce.ts")
    migration = read("apps/api/migrations/0006_public_search.js")
    openapi = read("packages/api-contracts/openapi.json")
    page = read("apps/storefront/app/search/page.tsx")
    results = read("apps/storefront/src/search/SearchResults.tsx")
    shell = read("apps/storefront/src/shell/StorefrontShell.tsx")
    css = read("apps/storefront/src/search/search.css")
    browser = read("scripts/foundation/test-storefront-search.mjs")
    integration = read("apps/api/src/test/integration/product-slice.test.ts")

    for required in [
        "SEARCH_NORMALIZATION_VERSION = 'fa-search-v1'",
        "if ([...input].length > 200)",
        "sd.title_normalized=",
        "prefixPattern",
        "sd.title_normalized like",
        "escape '!'",
        "ts_rank_cd",
        "sd.resource_id",
        "queryState: 'results' | 'no_results' | 'empty'",
    ]:
        assert required in search, required
    assert "similarity(" not in search and "word_similarity(" not in search
    assert "left(sd.title_normalized" not in search

    assert "export async function searchPage" in workflow
    assert "productCards(result.ids" in workflow and "facts(tx, result.ids" in workflow
    assert "storefront.search.products" in http
    assert "/api/v1/storefront/search/products" in openapi
    assert '"SearchPage"' in openapi

    assert "search_title" in integration and "enable_seqscan=off" in integration
    assert "explain (format json)" in integration.lower()

    assert "normalization_version='fa-search-v1'" in migration
    assert "normalization_version='fa-retrieval-v1'" in migration
    assert not re.search(r"\b(create|drop|alter|truncate)\b", migration, re.I)

    for required in [
        "robots: { index: false, follow: true }",
        "['q', 'page']",
        "[...query].length > 200",
        "request('storefront.search.products'",
        '<StorefrontShell currentPath="/search" searchQuery={query}>',
    ]:
        assert required in page, required
    assert "canonical" not in page.lower()

    for required in [
        "ProductCard",
        "queryState === 'empty'",
        "queryState === 'no_results'",
        "queryState === 'results'",
        'rel="prev"',
        'rel="next"',
    ]:
        assert required in results, required
    for forbidden in ["autocomplete", "Bestseller", "Featured", "Recommended", "تخفیف", "پرفروش"]:
        assert forbidden not in results, forbidden

    for required in [
        'role="search"',
        'action="/search"',
        'method="get"',
        'name="q"',
        "maxLength={200}",
    ]:
        assert required in shell, required

    assert not re.search(r"#[0-9a-fA-F]{3,8}\b|\brgba?\(", css), "Search palette fork"
    assert "@media" not in css, "Search introduced local breakpoint"
    assert "var(--control-min-block-size)" in css
    assert '"use client"' not in results and '"use client"' not in page

    for required in [
        "test-results/phase-07-search",
        "--channel=",
        "320, 800",
        "1280, 900",
        "x-robots-tag",
        "repeat(201)",
    ]:
        assert required in browser, required

    required_docs = [
        "docs/implementation/phase-07-public-search.md",
        "docs/testing/phase-07-validation.md",
    ]
    for name in required_docs:
        assert (ROOT / name).exists(), name
        assert read(name).strip(), name

    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(
        f"PASS: Phase 07 scope; {len(changed)} changed paths; "
        "dependencies/Admin/completed surfaces frozen."
    )
    print(
        "PASS: product-only fa-search-v1 retrieval, owner hydration, "
        "SSR noindex Search UI and browser gate present."
    )
    print(
        "LIMIT: suggestions, fuzzy relevance, facets/sort, content Search "
        "and indexable Search landings remain deferred."
    )


if __name__ == "__main__":
    main()
