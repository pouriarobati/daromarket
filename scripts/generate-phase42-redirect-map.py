"""Generate the executable Phase 42 SEO cutover redirect register."""
from pathlib import Path
import csv
from urllib.parse import parse_qs, urlencode

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs/seo/phase-13-redirect-map.csv"
OUTPUT = ROOT / "docs/seo/phase-42-redirect-map.csv"

ACCOUNT_TARGETS = {
    "E028": "/account/",
    "E029": "/account/#orders",
}
PRESERVE_RUNTIME = {
    "E027": "/cart/",
    "E042": "/checkout/",
}
PRODUCT_SEARCH_IDS = {
    "E080", "E081", "E082", "E083", "E084",
    "E085", "E086", "E087", "E088",
}


def product_search_target(row: dict[str, str]) -> str:
    query = parse_qs(row["source_query"], keep_blank_values=True)
    params: list[tuple[str, str]] = []
    term = query.get("s", [""])[0]
    if term:
        params.append(("q", term))
    orderby = query.get("orderby", [None])[0]
    if orderby == "price":
        params.append(("sort", "priceAsc"))
    elif orderby == "price-desc":
        params.append(("sort", "priceDesc"))
    if row["source_path"].startswith("/page/"):
        page = row["source_path"].strip("/").split("/")[1]
        params.append(("page", page))
    value = urlencode(params)
    return "/search/?" + value if value else "/search/"


def upgrade(row: dict[str, str]) -> dict[str, str]:
    output = dict(row)
    evidence = row["evidence_id"]
    if evidence in PRESERVE_RUNTIME:
        output.update({
            "disposition": "preserve_exact",
            "target": PRESERVE_RUNTIME[evidence],
            "redirect_status": "",
            "decision_state": "approved_runtime_available",
            "rationale": "Equivalent Storefront runtime now exists at the legacy path.",
        })
    elif evidence in ACCOUNT_TARGETS:
        output.update({
            "disposition": "redirect_permanent",
            "target": ACCOUNT_TARGETS[evidence],
            "redirect_status": "308",
            "decision_state": "approved_runtime_equivalence",
            "rationale": "Legacy account intent is now served by the Customer Account workspace.",
        })
    elif evidence in PRODUCT_SEARCH_IDS:
        output.update({
            "disposition": "redirect_permanent",
            "target": product_search_target(row),
            "redirect_status": "308",
            "decision_state": "approved_runtime_equivalence",
            "rationale": "Legacy product-only search intent maps exactly to the new product Search contract.",
        })
    return output


def main() -> None:
    with SOURCE.open(encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))
    if len(rows) != 89:
        raise SystemExit(f"Expected 89 migration rows, got {len(rows)}")

    upgraded = [upgrade(row) for row in rows]
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=rows[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(upgraded)
    print(f"Wrote {len(upgraded)} Phase 42 migration rows to {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
