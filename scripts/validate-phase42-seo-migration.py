"""Validate Phase 42 redirect-map safety and coverage."""
from pathlib import Path
import csv

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "references/current-site/url-inventory.csv"
REGISTER = ROOT / "docs/seo/phase-42-redirect-map.csv"

APPROVED_REDIRECTS = {
    "E003", "E028", "E029",
    "E080", "E081", "E082", "E083", "E084",
    "E085", "E086", "E087", "E088",
}
PRESERVED_RUNTIME = {"E001", "E002", "E004", "E027", "E042"}


def main() -> None:
    with SOURCE.open(encoding="utf-8-sig", newline="") as handle:
        inventory = list(csv.DictReader(handle))
    with REGISTER.open(encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))

    assert len(inventory) == 89
    assert len(rows) == 89
    assert [r["evidence_id"] for r in rows] == [r["evidence_id"] for r in inventory]
    by_id = {row["evidence_id"]: row for row in rows}
    for evidence in APPROVED_REDIRECTS:
        row = by_id[evidence]
        assert row["disposition"] == "redirect_permanent", evidence
        assert row["redirect_status"] in {"301", "308"}, evidence
        assert row["target"].startswith("/"), evidence
        assert row["target"] != row["source_path"], evidence

    for evidence in PRESERVED_RUNTIME:
        row = by_id[evidence]
        assert row["disposition"] == "preserve_exact", evidence

    executable_sources = {
        row["source_path"]
        for row in rows
        if row["evidence_id"] in APPROVED_REDIRECTS
    }
    for evidence in APPROVED_REDIRECTS:
        target_path = by_id[evidence]["target"].split("?", 1)[0].split("#", 1)[0]
        assert target_path not in executable_sources, f"redirect chain risk: {evidence}"

    ambiguous = {"E025", "E026", "E061", "E062", "E063", "E064"}
    for evidence in ambiguous:
        assert by_id[evidence]["decision_state"] == "target_semantics_review_required"

    print("Phase 42 SEO migration register: PASS")


if __name__ == "__main__":
    main()
