"""Offline validation of Phase 01 documentation/evidence; no dependencies/network."""
import csv
import argparse
import json
import pathlib
import re
import runpy
import subprocess
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[1]
REF = ROOT / "references" / "current-site"


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--phase-02", action="store_true", help="Allow explicitly authorized architecture/instruction updates while preserving source evidence")
    args = parser.parse_args()
    required = ["url-inventory", "page-types", "information-architecture", "catalog-current-state", "product-detail-current-state", "plp-current-state", "search-current-state", "cart-current-state", "checkout-current-state", "customer-current-state", "content-current-state", "third-party-services", "business-flows", "domain-map", "methodology"]
    paths = [ROOT / "docs" / "discovery" / (name + ".md") for name in required]
    paths += [ROOT / "docs" / "requirements" / (name + ".md") for name in ["admin-requirements", "functional-requirements", "non-functional-requirements", "open-questions", "traceability"]]
    paths += [ROOT / "docs" / "seo" / (name + ".md") for name in ["current-state", "url-preservation-candidates"]]
    paths += [ROOT / "docs" / (name + ".md") for name in ["business-capabilities", "current-state", "project-status"]]
    require(all(p.is_file() and p.stat().st_size for p in paths), "Required documentation missing/empty")
    local_links = 0
    table_count = 0
    for doc in ROOT.rglob("*.md"):
        if ".git" in doc.parts:
            continue
        content = doc.read_text(encoding="utf-8")
        table_width = None
        for line in content.splitlines():
            if line.startswith("|"):
                width = len(re.split(r"(?<!\\)\|", line))
                if table_width is None:
                    table_width = width
                    table_count += 1
                require(width == table_width, f"Inconsistent Markdown table columns: {doc.relative_to(ROOT)}")
            else:
                table_width = None
        for target in re.findall(r"\[[^\]]*\]\(([^)]+)\)", content):
            if target.startswith(("https://", "http://", "#", "mailto:")):
                continue
            target = target.split("#", 1)[0]
            require((doc.parent / urllib.parse.unquote(target)).exists(), f"Broken link: {doc.relative_to(ROOT)} -> {target}")
            local_links += 1
    captures = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((REF / "captures").glob("E*.json"))]
    by_id = {c["id"]: c for c in captures}
    require(len(captures) == 89 and len(by_id) == 89, "Capture count or evidence ID conflict")
    for c in captures:
        require("error" not in c and c.get("status") in {200, 404}, f"Capture failure: {c['id']}")
        require(c["method"] == "GET" and not c["cookies_persisted"], "Unexpected request behavior")
        require(re.fullmatch(r"[a-f0-9]{64}", c["response_sha256"]), "Missing response fingerprint")
    cart_captures = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((REF / "cart-session").glob("C*.json"))]
    cart_by_id = {c["id"]: c for c in cart_captures}
    require(list(cart_by_id) == [f"C{i:03}" for i in range(1, 10)], "Cart-session evidence missing or repeated")
    require([c["id"] for c in cart_captures if c["method"] == "POST"] == ["C003", "C005", "C008"], "Unexpected cart-session submissions")
    for c in cart_captures:
        require(c["status"] == 200 and not c["redirects"], "Unexpected cart response/redirect")
        require(c["request_values_stored"] is False and c["cookie_storage"] == "memory only; discarded at end", "Unexpected session evidence retention")
        require(re.fullmatch(r"[a-f0-9]{64}", c["response_sha256"]), "Missing cart response fingerprint")
        if c["method"] == "POST":
            require(c["url"] in {by_id["E053"]["url"], "https://daromarket.com/cart/"}, "Unexpected POST destination")
    require(cart_by_id["C007"]["method"] == "GET" and cart_by_id["C007"]["final_url"] == "https://daromarket.com/checkout/", "Checkout was not view-only")
    require(any("سبد خرید شما در حال حاضر خالی است" in t for t in cart_by_id["C009"]["functional_text"]), "Final empty-cart evidence missing")
    require(not any(field.get("name", "").startswith("cart[") for form in cart_by_id["C009"]["forms"] for field in form["fields"]), "Temporary cart not empty")
    for plan in REF.glob("plan-*.json"):
        for target in json.loads(plan.read_text(encoding="utf-8-sig")):
            require(by_id[target["id"]]["url"] == target["url"], "Plan and capture do not match")
    with (REF / "url-inventory.csv").open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream))
    require(len(rows) == len(captures), "CSV capture coverage mismatch")
    for row in rows:
        c = by_id[row["evidence_id"]]
        require(row["url"] == c["url"] and row["http_status"] == str(c["status"]), "CSV evidence mismatch")
    summary = json.loads((REF / "crawl-summary.json").read_text(encoding="utf-8"))
    require(summary["capture_count"] == 89 and summary["leaf_sitemap_count"] == 17 and summary["capture_kinds"]["page"] == 69, "Summary mismatch")
    require(summary["total_evidence_responses"] == 98 and summary["separate_cart_session"]["methods"] == {"GET": 6, "POST": 3}, "Cart-session summary mismatch")
    trace = (ROOT / "docs" / "requirements" / "traceability.md").read_text(encoding="utf-8")
    ids = []
    for filename in ("functional-requirements.md", "admin-requirements.md", "non-functional-requirements.md"):
        source = (ROOT / "docs" / "requirements" / filename).read_text(encoding="utf-8")
        ids += re.findall(r"^\| ([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-\d{3}) \|", source, re.M)
    require(len(ids) == len(set(ids)), "Duplicate requirement IDs")
    for req_id in ids:
        require(f"| {req_id} |" in trace, f"Untraced requirement: {req_id}")
    for doc in (ROOT / "docs").rglob("*.md"):
        for evidence_id in re.findall(r"\b[EC]\d{3}\b", doc.read_text(encoding="utf-8")):
            require(evidence_id in by_id or evidence_id in cart_by_id, f"Missing evidence reference: {evidence_id}")
    for script in (ROOT / "scripts").glob("*.py"):
        compile(script.read_text(encoding="utf-8"), str(script), "exec")
    capture_module = runpy.run_path(str(ROOT / "scripts" / "capture-current-site.py"))
    safe = capture_module["safe_url"]
    for url in ("https://example.com/", "https://daromarket.com/?add-to-cart=123", "https://daromarket.com/?remove_item=123", "https://daromarket.com/wp-admin/", "https://daromarket.com/?wc-ajax=checkout"):
        require(not safe(url), "Unsafe discovery URL permitted")
    require(safe("https://daromarket.com/?s=test&post_type=product"), "Read-only search unexpectedly blocked")
    for forbidden in ("apps", "packages", "src", "frontend", "backend", "admin", "node_modules", "package.json", "package-lock.json", "docker-compose.yml"):
        require(not (ROOT / forbidden).exists(), f"Unexpected application artifact: {forbidden}")
    preserved = ["AGENTS.md", ".gitignore", "docs/design", "docs/decisions", "docs/architecture", "references/design", "references/external/phase-00-request.original.txt"]
    if args.phase_02:
        # Phase 02 explicitly authorizes AGENTS/architecture/ADR changes. Keep the
        # historical default strict, and retain all original design/source guards.
        preserved = [".gitignore", "docs/design", "references/design", "references/current-site", "docs/discovery", "docs/seo", "references/external/phase-00-request.original.txt", "references/external/phase-01-request.original.txt"]
    result = subprocess.run(["git", "diff", "HEAD", "--", *preserved], cwd=ROOT, capture_output=True, check=True)
    require(not result.stdout, "Protected Phase 00 foundation unexpectedly modified")
    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(f"PASS: {len(paths)} required documents, {local_links} local links, {table_count} Markdown tables, 89 read-only + 9 cart-session captures, verified empty-cart cleanup, 17 leaf sitemaps, CSV/plan consistency, {len(ids)} unique traced requirements, script syntax and URL guards, no app scaffolding, Phase 00 assets preserved.")


if __name__ == "__main__":
    main()
