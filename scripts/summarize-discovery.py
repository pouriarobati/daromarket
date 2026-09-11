"""Regenerate local Phase 01 inventories from saved captures; no network access."""
import collections
import csv
import json
import pathlib
import re
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[1]
REF = ROOT / "references" / "current-site"


def normalized(url):
    parts = urllib.parse.urlsplit(url)
    path = urllib.parse.quote(parts.path, safe="/%:@-._~!$&'()*+,;=")
    path = re.sub(r"%[a-fA-F0-9]{2}", lambda m: m[0].upper(), path)
    return urllib.parse.urlunsplit((parts.scheme.lower(), parts.netloc.lower(), path, parts.query, ""))


def classify(url, kind="page"):
    if kind != "page":
        return kind
    parts = urllib.parse.urlsplit(url)
    path = urllib.parse.unquote(parts.path)
    query = urllib.parse.parse_qs(parts.query, keep_blank_values=True)
    if "s" in query:
        return "Product search" if query.get("post_type") == ["product"] else "Generic search"
    if path in {"", "/"}:
        return "Homepage / host check"
    if path.startswith("/product/"):
        return "Product variant URL" if "attribute_pa_number" in query else "Product detail"
    if path.startswith("/product-category/"):
        return "Category listing"
    if path.startswith("/brand/"):
        return "Brand listing"
    if path.startswith("/category/"):
        return "Article category"
    if path.endswith(".kml"):
        return "Location data reference"
    if path.startswith("/shop"):
        return "Shop / listing state"
    if path.startswith("/my-account"):
        return "Account / authentication gate"
    names = {"/cart/": "Empty cart", "/checkout/": "Checkout entry", "/order_tracking/": "Order tracking", "/contactus/": "Contact", "/certificate/": "Certificates", "/blog/": "Blog landing", "/blog-post/": "Blog landing", "/سوالات-متداول/": "FAQ", "/علاقه-مندی-ها/": "Wishlist", "/مقایسه/": "Comparison", "/پشتیبانی/": "Support", "/تخفیفات-دارومارکت/": "Promotion landing", "/برگه-اصلی/": "Legacy homepage", "/تست/": "Test page"}
    return names.get(path, "Article / root content")


def main():
    captures = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((REF / "captures").glob("E*.json"))]
    cart_captures = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((REF / "cart-session").glob("C*.json"))]
    columns = ["evidence_id", "url", "normalized_url", "initial_http_status", "http_status", "final_url", "page_title", "canonical", "robots_meta", "classification", "source", "query_parameters", "captured_at_utc", "error"]
    with (REF / "url-inventory.csv").open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=columns)
        writer.writeheader()
        for c in captures:
            writer.writerow(dict(zip(columns, [c["id"], c["url"], normalized(c["url"]), c["redirects"][0]["status"] if c.get("redirects") else c.get("status", ""), c.get("status", ""), c.get("final_url", ""), c.get("title", ""), " | ".join(c.get("canonical", [])), c.get("meta", {}).get("robots", ""), classify(c["url"], c["kind"]), c.get("source", ""), ", ".join(urllib.parse.parse_qs(urllib.parse.urlsplit(c["url"]).query, keep_blank_values=True)), c["captured_at_utc"], c.get("error", "")])) )
    leaf_maps = [c for c in captures if c["kind"] == "sitemap" and c.get("root_element", "").endswith("urlset")]
    locations = [u for c in leaf_maps for u in c["locations"]]
    unique_locations = {normalized(u) for u in locations}
    linked = {normalized(x["url"]) for c in captures for x in c.get("links", []) if urllib.parse.urlsplit(x["url"]).hostname in {"daromarket.com", "www.daromarket.com"}}
    summary = {
        "capture_count": len(captures), "unique_requested_urls": len({normalized(c["url"]) for c in captures}),
        "separate_cart_session": {"capture_count": len(cart_captures), "methods": dict(collections.Counter(c["method"] for c in cart_captures)), "final_status_counts": dict(collections.Counter(str(c["status"]) for c in cart_captures)), "index": "cart-session/README.md"},
        "total_evidence_responses": len(captures) + len(cart_captures),
        "capture_kinds": dict(collections.Counter(c["kind"] for c in captures)),
        "final_status_counts": dict(collections.Counter(str(c.get("status", "error")) for c in captures)),
        "page_classification_counts": dict(collections.Counter(classify(c["url"], c["kind"]) for c in captures)),
        "leaf_sitemap_count": len(leaf_maps), "sitemap_location_entries": len(locations),
        "unique_sitemap_locations": len(unique_locations),
        "unique_internal_anchor_destinations": len(linked),
        "unique_discovered_locations_and_anchors": len(unique_locations | linked),
        "discovered_sitemap_patterns": dict(sorted(collections.Counter(classify(u) for u in unique_locations).items())),
        "unique_final_html_urls": len({normalized(c["final_url"]) for c in captures if c["kind"] == "page" and "final_url" in c}),
        "sitemaps": [{k: c.get(k) for k in ("id", "url", "status", "location_count", "image_location_count")} for c in leaf_maps],
        "limitations": "Counts include discovered but unvisited routes, action anchors, media/KML if present, and query states; they are not a count of valid business pages or active products. Public data is point-in-time."
    }
    (REF / "crawl-summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    lines = ["# URL inventory", "", "Observed capture date: 2026-09-11. See [methodology](methodology.md), [CSV](../../references/current-site/url-inventory.csv), and [machine-readable summary](../../references/current-site/crawl-summary.json).", "", f"{len(captures)} captures; {summary['unique_requested_urls']} distinct normalized request URLs; {summary['capture_kinds'].get('page', 0)} HTML captures; {summary['unique_final_html_urls']} distinct final HTML URLs (including error pages). Robots and both sitemap entry points were checked; all {len(leaf_maps)} linked sitemap files were read.", "", f"The leaf sitemaps contain {len(locations)} location entries, representing {len(unique_locations)} unique normalized locations. These are discovered URLs, not fully crawled pages. The CSV inventories only explicitly requested representatives; capture JSON preserves the sitemap location lists.", "", "## Interpretation", "", "The CSV records original and normalized URLs, initial and final HTTP status, final URL, title, canonical, robots, classification, discovery source, query names, and capture time. Redirects are in individual captures. Normalization lowercases scheme/host, uppercases path percent escapes, encodes Unicode, and drops fragments; it preserves query order and trailing slashes. It does not assume redirects or merge functional filters. Blank metadata means not present in the captured response, not an inferred default.", "", "## Representatives", "", "| Evidence | Requested path / host | Classification | Initial → final HTTP | Robots |", "| --- | --- | --- | --- | --- |"]
    lines.insert(6, f"Separate from this read-only URL inventory, [the authorized temporary cart session](../../references/current-site/cart-session/README.md) records {len(cart_captures)} additional responses (add, quantity update, reload, checkout view and verified removal). The combined evidence total is {len(captures) + len(cart_captures)} responses, not distinct pages. Cart-session states are indexed separately because a URL alone does not identify a session state.")
    lines.insert(7, "")
    for c in captures:
        if c["kind"] != "page":
            continue
        u = urllib.parse.urlsplit(c["url"])
        label = urllib.parse.unquote(u.path + ("?" + u.query if u.query else "")) or "/"
        if u.netloc != "daromarket.com" or u.scheme != "https":
            label = c["url"]
        first = c["redirects"][0]["status"] if c.get("redirects") else c.get("status", "Unknown")
        robot = c.get("meta", {}).get("robots", "Not present").split(", max-")[0]
        lines.append(f"| [{c['id']}](../../references/current-site/captures/{c['id']}.json) | `{label}` | {classify(c['url'])} | {first} → {c.get('status', 'Unknown')} | {robot} |")
    lines += ["", "## Important patterns", "", "- `/product/{slug}/` and observed `?attribute_pa_number=30` / `60` variant links.", "- `/product-category/{ancestor...}/{slug}/`, including nested taxonomy and `/page/{n}/`.", "- `/brand/{slug}/`, `/shop/`, `/shop/page/{n}/`.", "- `stock_status`, `min_price`, `max_price`, `orderby`, `per_page`, `shop_view`, and `per_row` on listing links; only the documented sample was fetched.", "- `/?s={query}&post_type=product` is the observed product-search form; `/?s={query}` is generic search. Search pagination can use `/page/{n}/?s=...&post_type=product`; sorting can switch to `/shop/?s=...&post_type=product&orderby=...`.", "- `/cart/`, `/checkout/`, `/my-account/`, `/my-account/orders/`, `/order_tracking/` and observed login parameters.", "- `/blog-post/`, `/blog/`, root Persian article slugs, `/category/{slug}/`, and informational/legacy Persian root paths.", "", "No private account URLs, legal policy URLs, or unseen routes have been invented. Registration/password-recovery links and forms were observed but not submitted. See [preservation candidates](../seo/url-preservation-candidates.md).", ""]
    (ROOT / "docs" / "discovery" / "url-inventory.md").write_text("\n".join(lines), encoding="utf-8")
    trace = ["# Requirements traceability", "", "Requirement definitions are authoritative in the linked registers. Priorities and detailed behaviors are Recommendations unless explicitly marked Confirmed constraint. Evidence describes the current site; it does not approve the proposed solution. Ranges in source columns refer to captures in the [URL inventory](../discovery/url-inventory.md).", "", "| Requirement | Definition | Evidence / rationale | Status and remaining validation |", "| --- | --- | --- | --- |"]
    for filename in ("functional-requirements.md", "admin-requirements.md", "non-functional-requirements.md"):
        body = (ROOT / "docs" / "requirements" / filename).read_text(encoding="utf-8")
        for row in body.splitlines():
            match = re.match(r"\| ([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-\d{3}) \|", row)
            if not match:
                continue
            req_id = match[1]
            cells = [cell.strip() for cell in row.strip("|").split("|")]
            evidence_ids = sorted(set(re.findall(r"\b[EC]\d{3}\b", row)))
            evidence_links = [f"[{i}](../../references/current-site/{'cart-session' if i.startswith('C') else 'captures'}/{i}.json)" for i in evidence_ids]
            if filename == "functional-requirements.md":
                basis = cells[1]
                rationale = ", ".join(evidence_links) or "[Approved ownership/security principles](../decisions/0001-first-party-ownership.md); [business flows](../discovery/business-flows.md)"
                status = "Confirmed ownership constraint" if req_id == "OWN-001" else "Recommendation; " + basis
            elif filename == "admin-requirements.md":
                rationale = "[Ownership](../decisions/0001-first-party-ownership.md); [catalog evidence](../discovery/catalog-current-state.md); [Admin flow](../discovery/business-flows.md)"
                status = "Recommendation, derived operational need; private Admin not observed; Q-ADM-01/02"
            else:
                rationale = ", ".join(evidence_links) or "[SEO findings](../seo/current-state.md); [production constraints](../../AGENTS.md); standards cited in definition"
                status = "Recommendation; measurable target/policy approval and implementation verification outstanding"
            trace.append(f"| {req_id} | [{filename}]({filename}) | {rationale} | {status} |")
    trace += ["", "## Evidence gaps and decision gates", "", "- [Open questions](open-questions.md) identify decisions blocked by missing business inputs; an evidence link never substitutes for the answer.", "- [Temporary cart evidence](../../references/current-site/cart-session/README.md) verifies HTTP add/update/remove, same-session reload and populated checkout source. Browser persistence/UX, shipping calculation, coupon validation, final guest eligibility, payment/order execution, authenticated account behavior and mobile rendering remain unverified.", "- [Design coverage](../design/coverage.md) is still unknown. Current-site captures are not approved final designs.", "- [SEO findings](../seo/current-state.md) and [URL candidates](../seo/url-preservation-candidates.md) guide investigation; they do not approve a migration or indexing policy.", "- Architecture ADRs must refer back to requirement IDs and explain decisions/trade-offs when Phase 02 is authorized.", ""]
    (ROOT / "docs" / "requirements" / "traceability.md").write_text("\n".join(trace), encoding="utf-8")
    print(json.dumps({k:v for k,v in summary.items() if k != "sitemaps"}, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
