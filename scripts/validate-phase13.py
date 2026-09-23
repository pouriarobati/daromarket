"""Phase 13 SEO migration preparation scope/preservation gate."""
from pathlib import Path
import csv
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASELINE = "3b69daf"
SOURCE = ROOT / "references/current-site/url-inventory.csv"
MAP = ROOT / "docs/seo/phase-13-redirect-map.csv"
ALLOWED = {
    "README.md",
    "docs/project-status.md",
    "docs/implementation/design-implementation-plan.md",
    "docs/implementation/phase-13-seo-migration.md",
    "docs/testing/phase-13-validation.md",
    "docs/seo/phase-13-redirect-map.csv",
    "scripts/README.md",
    "scripts/generate-phase13-redirect-map.py",
    "scripts/validate-phase13.py",
    "scripts/foundation/test-storefront-shell.mjs",
    "apps/storefront/app/sitemap_index.xml/route.ts",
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
        "apps/storefront/app/[...segments]", "apps/storefront/app/search",
        "apps/storefront/app/sitemaps", "apps/storefront/app/sitemap.xml",
        "apps/storefront/app/robots.txt", "apps/storefront/src",
        "apps/storefront/test",
    ]
    drift = git("diff", "--name-only", BASELINE, "--", *frozen).decode().strip()
    assert not drift, "Frozen runtime surface drift: " + drift

    with SOURCE.open(encoding="utf-8-sig", newline="") as handle:
        source = list(csv.DictReader(handle))
    with MAP.open(encoding="utf-8", newline="") as handle:
        mapped = list(csv.DictReader(handle))
    assert len(source) == 89 and len(mapped) == 89

    source_by_id = {row["evidence_id"]: row for row in source}
    map_by_id = {row["evidence_id"]: row for row in mapped}
    assert set(source_by_id) == set(map_by_id)
    for evidence, row in source_by_id.items():
        assert map_by_id[evidence]["source_url"] == row["normalized_url"], evidence
        assert map_by_id[evidence]["classification"] == row["classification"], evidence


    e003 = map_by_id["E003"]
    assert e003["source_path"] == "/sitemap_index.xml"
    assert e003["disposition"] == "redirect_permanent"
    assert e003["target"] == "/sitemap.xml"
    assert e003["redirect_status"] == "308"
    assert e003["decision_state"] == "approved_observed_equivalence"

    executable = [
        row for row in mapped
        if row["decision_state"] == "approved_observed_equivalence"
        and row["redirect_status"] in {"301", "308"}
    ]
    assert [row["evidence_id"] for row in executable] == ["E003"]

    dispositions = {}
    for row in mapped:
        dispositions[row["disposition"]] = dispositions.get(row["disposition"], 0) + 1
    assert dispositions == {
        "preserve_exact": 4,
        "redirect_permanent": 1,
        "legacy_sitemap_retirement_deferred": 17,
        "ingress_redirect_preserve": 3,
        "functional_mapping_deferred": 23,
        "utility_mapping_deferred": 7,
        "content_mapping_deferred": 11,
        "quarantine_test_page": 1,
        "preserve_path_identity_mapping_required": 17,
        "preserve_query_intent_mapping_required": 2,
        "path_normalization_preserve": 2,
        "quarantine_404_review": 1,
    }


    route = read("apps/storefront/app/sitemap_index.xml/route.ts")
    assert "status: 308" in route
    assert "publicOrigin + '/sitemap.xml'" in route
    assert "'cache-control': 'no-store'" in route

    browser = read("scripts/foundation/test-storefront-shell.mjs")
    assert "fetch(origin + '/sitemap_index.xml', { redirect: 'manual' })" in browser
    assert "seoResponse.status, 308" in browser
    assert "origin + '/sitemap.xml'" in browser

    generator = read("scripts/generate-phase13-redirect-map.py")
    assert "Expected preserved 89-row discovery inventory" in generator
    assert "q_seo_01_02_blocked" in generator
    assert "source_identity_export_required" in generator
    assert "target_runtime_unavailable" in generator

    for name in [
        "docs/implementation/phase-13-seo-migration.md",
        "docs/testing/phase-13-validation.md",
    ]:
        assert (ROOT / name).exists() and read(name).strip()

    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(f"PASS: Phase 13 scope; {len(changed)} changed paths; application commerce/API/data surfaces frozen.")
    print("PASS: all 89 discovery URLs have evidence-bound dispositions; only E003 is executable in-app.")
    print("LIMIT: Q-SEO-01/02, identity exports, content/runtime mapping, ingress cutover and Search Console remain launch gates.")


if __name__ == "__main__":
    main()
