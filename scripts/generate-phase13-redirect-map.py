"""Generate the Phase 13 evidence-bound redirect disposition register."""
from pathlib import Path
import csv
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "references/current-site/url-inventory.csv"
OUTPUT = ROOT / "docs/seo/phase-13-redirect-map.csv"
FIELDS = [
    "evidence_id", "source_url", "source_path", "source_query", "classification",
    "observed_initial_status", "observed_final_url", "disposition", "target",
    "redirect_status", "decision_state", "rationale",
]

IDENTITY_CLASSES = {"Product detail", "Category listing", "Brand listing"}
CONTENT_CLASSES = {
    "Blog landing", "Article / root content", "Article category", "Contact", "FAQ",
    "Certificates", "Support", "Promotion landing", "Legacy homepage",
}
UTILITY_CLASSES = {
    "Empty cart", "Account / authentication gate", "Wishlist", "Comparison",
    "Checkout entry", "Order tracking",
}
SEARCH_CLASSES = {"Product search", "Generic search", "Shop / listing state"}


def classify(row: dict[str, str]) -> tuple[str, str, str, str, str]:
    evidence = row["evidence_id"]
    parsed = urlsplit(row["normalized_url"])
    path = parsed.path or "/"
    final = row["final_url"]
    classification = row["classification"]

    if evidence == "E001":
        return "preserve_exact", "/robots.txt", "", "approved", "Existing robots endpoint remains executable."
    if evidence == "E002":
        return "preserve_exact", "/sitemap.xml", "", "approved", "Current public sitemap entry point is retained."
    if evidence == "E003":
        return (
            "redirect_permanent", "/sitemap.xml", "308", "approved_observed_equivalence",
            "Legacy sitemap index alias is equivalent to the new sitemap index endpoint.",
        )
    if classification == "sitemap":
        return (
            "legacy_sitemap_retirement_deferred", "", "", "cutover_review_required",
            "Legacy leaf sitemap filenames are replaced by authoritative partitioned sitemaps; do not mass-redirect without cutover review.",
        )

    if row["initial_http_status"] == "301" and final and parsed.path in ("", "/"):
        return (
            "ingress_redirect_preserve", final, "301", "deployment_ingress_required",
            "Observed host/scheme normalization must be reproduced at ingress without adding a redirect chain.",
        )
    if evidence in {"E072", "E073"}:
        return (
            "path_normalization_preserve", urlsplit(final).path, "301", "deployment_or_framework_verify",
            "Observed trailing-slash normalization is a continuity requirement; verify one-hop behavior on the target.",
        )

    if evidence == "E077":
        return (
            "quarantine_404_review", "", "", "q_seo_02_blocked",
            "Sampled sitemap-listed editorial category already returned 404; do not invent a replacement.",
        )
    if evidence == "E049":
        return (
            "quarantine_test_page", "", "", "content_owner_review_required",
            "Observed public test/placeholder page must not be silently migrated as approved content.",
        )
    if classification in IDENTITY_CLASSES:
        return (
            "preserve_path_identity_mapping_required", path, "", "source_identity_export_required",
            "Preserve the legacy path when the same owner identity is imported; otherwise map only after identity evidence.",
        )
    if classification == "Product variant URL":
        return (
            "preserve_query_intent_mapping_required", "", "", "variant_identity_mapping_required",
            "Legacy option query intent must be mapped to an executable variant contract before any redirect.",
        )
    if classification in SEARCH_CLASSES:
        return (
            "functional_mapping_deferred", "", "", "target_semantics_review_required",
            "Legacy listing/search semantics are not universally equivalent to the current product-only Search or Category routes.",
        )
    if classification in CONTENT_CLASSES:
        return (
            "content_mapping_deferred", "", "", "q_seo_01_02_blocked",
            "Content/landing retirement or redirect needs traffic/backlink evidence and intentional-landing review.",
        )
    if classification in UTILITY_CLASSES:
        return (
            "utility_mapping_deferred", "", "", "target_runtime_unavailable",
            "Utility/account/checkout destination is not yet an executable equivalent in the new Storefront.",
        )
    if classification == "Homepage / host check":
        return (
            "preserve_exact", "/", "", "approved",
            "Canonical HTTPS non-www Homepage path remains `/`.",
        )
    return (
        "manual_review_required", "", "", "unresolved",
        "No evidence-safe equivalent target is established for this sampled URL.",
    )


def main() -> None:
    with SOURCE.open(encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))
    assert len(rows) == 89, f"Expected preserved 89-row discovery inventory, got {len(rows)}"

    output: list[dict[str, str]] = []
    for row in rows:
        parsed = urlsplit(row["normalized_url"])
        disposition, target, status, state, rationale = classify(row)
        output.append({
            "evidence_id": row["evidence_id"],
            "source_url": row["normalized_url"],
            "source_path": parsed.path or "/",
            "source_query": parsed.query,            "classification": row["classification"],
            "observed_initial_status": row["initial_http_status"],
            "observed_final_url": row["final_url"],
            "disposition": disposition,
            "target": target,
            "redirect_status": status,
            "decision_state": state,
            "rationale": rationale,
        })

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(output)
    print(f"Wrote {len(output)} evidence-bound migration dispositions to {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
