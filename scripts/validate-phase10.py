"""Phase 10 Homepage Brand-discovery scope/preservation gate."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASELINE = "a3f8102"
ALLOWED = {
    "README.md",
    "docs/project-status.md",
    "docs/implementation/design-implementation-plan.md",
    "docs/implementation/phase-10-home-brand-discovery.md",
    "docs/testing/phase-10-validation.md",
    "scripts/README.md",
    "scripts/validate-phase10.py",
    "scripts/foundation/test-storefront-shell.mjs",
    "apps/storefront/src/home/Homepage.tsx",
    "apps/storefront/src/home/homepage.css",
    "apps/storefront/test/home.test.tsx",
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

    frozen = [
        "package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml",
        "apps/api", "apps/admin", "packages",
        "apps/storefront/app", "apps/storefront/src/pdp",
        "apps/storefront/src/search", "apps/storefront/src/plp",
        "apps/storefront/src/shell",
        "apps/storefront/src/product-discovery",
        "apps/storefront/test/brand.test.tsx",
        "apps/storefront/test/plp.test.tsx",
        "apps/storefront/test/search.test.tsx",
    ]
    drift = git("diff", "--name-only", BASELINE, "--", *frozen).decode().strip()
    assert not drift, "Frozen surface drift: " + drift

    home = read("apps/storefront/src/home/Homepage.tsx")
    css = read("apps/storefront/src/home/homepage.css")
    unit = read("apps/storefront/test/home.test.tsx")
    browser = read("scripts/foundation/test-storefront-shell.mjs")


    assert "navigation.brands.length > 0" in home
    assert "navigation.brands.map((brand)" in home
    assert 'href={brand.path}' in home
    assert "{brand.name}" in home
    assert 'aria-label="برندها"' in home
    assert 'id="home-brands-heading"' in home
    assert '"use client"' not in home
    for forbidden in [".sort(", ".slice(", "ProductCard", "carousel", "banner", "featured", "sponsored"]:
        assert forbidden not in home

    assert ".home__brand-grid" in css and ".home__brand-link" in css
    assert "@media" not in css
    assert "var(--control-min-block-size)" in css
    assert "#" not in css

    for required in [
        "Homepage renders published Category and Brand navigation in API order",
        "Homepage keeps Brand discovery when Category navigation is empty",
        "Homepage omits the Brand module when no published Brand navigation exists",
    ]:
        assert required in unit, required


    for required in [
        "homepageNavigation.brands",
        ".home__brand-link",
        "home__brand-grid",
        "No-JS",
        "برندها",
    ]:
        assert required in browser, required
    assert "categoryColumns" in browser and "brandColumns" in browser
    assert "homeGeometry.brandColumns" in browser
    assert "font-size:200%" in browser

    for name in [
        "docs/implementation/phase-10-home-brand-discovery.md",
        "docs/testing/phase-10-validation.md",
    ]:
        assert (ROOT / name).exists() and read(name).strip()

    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(
        f"PASS: Phase 10 scope; {len(changed)} changed paths; "
        "API/backend/database/dependencies and completed Storefront commerce surfaces frozen."
    )
    print(
        "PASS: Homepage renders API-ordered Brand discovery using supplied paths, "
        "SSR native links and existing responsive tokens."
    )
    print(
        "LIMIT: Brand logos/curation, Home merchandising/SEO composition, "
        "facets and Cart/Checkout remain gated."
    )


if __name__ == "__main__":
    main()
