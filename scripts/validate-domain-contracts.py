"""Offline Phase 03/03.5 contract checks. Stdlib only; no network or app runtime."""
import hashlib
import json
import pathlib
import re
import subprocess
import sys
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[1]
BASELINE = "30c0f33"
REQ = r"^\| ([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-\d{3}) \|"
EXPECTED = {
    "domain": "domain-map catalog taxonomy attributes pricing inventory tax promotions cart checkout order payment customer identity media seo content audit integrations",
    "data": "conventions relational-model constraints index-strategy concurrency",
    "contracts": "events search money",
    "api": "conventions errors schemas admin/catalog admin/commerce admin/access admin/content storefront/catalog storefront/commerce storefront/identity",
    "security": "admin-permissions sessions data-boundaries",
    "implementation": "product-vertical-slice phase-04-entry",
    "testing": "phase-03-validation phase-03-task-checklist phase-03-5-validation phase-03-5-contract-cases",
    "requirements": "phase-03-5-decision-closure",
}
ALLOWED_EXISTING = {
    "AGENTS.md", "README.md", "docs/project-status.md",
    "docs/requirements/open-questions.md", "docs/requirements/traceability.md",
    "docs/testing/README.md", "scripts/README.md", "references/external/README.md",
}
APPROVED_PERMISSIONS = set("""
catalog.product.read catalog.product.create catalog.product.update catalog.product.publish
catalog.product.unpublish catalog.product.archive catalog.sku.manage
catalog.category.read catalog.category.manage catalog.brand.read catalog.brand.manage
catalog.attribute.read catalog.attribute.manage media.read media.upload media.manage
pricing.read pricing.change promotion.read promotion.manage inventory.read inventory.adjust order.read order.transition
payment.read payment.reconcile customer.read customer.pii.read content.read content.edit
content.review content.publish seo.read seo.manage staff.read staff.manage role.read
role.manage staff.roles.assign audit.read operations.jobs.read operations.jobs.manage
""".split())


def require(value, message):
    if not value:
        raise AssertionError(message)


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def table_rows(content):
    for line in content.splitlines():
        if line.startswith("|"):
            yield [cell.strip() for cell in re.split(r"(?<!\\)\|", line)[1:-1]]


def anchors(content):
    result = set()
    counts = {}
    for heading in re.findall(r"^#{1,6} (.+)$", content, re.M):
        slug = re.sub(r"[^\w\- ]", "", heading.lower()).replace(" ", "-")
        occurrence = counts.get(slug, 0)
        counts[slug] = occurrence + 1
        result.add(slug if occurrence == 0 else f"{slug}-{occurrence}")
    return result


def main():
    subprocess.run([sys.executable, "scripts/validate-discovery.py", "--phase-02"],
                   cwd=ROOT, check=True)
    required = {f"docs/{folder}/{name}.md" for folder, names in EXPECTED.items()
                for name in names.split()}
    for path in required:
        require((ROOT / path).is_file() and len(read(path)) > 300,
                f"Missing/empty Phase 03 document: {path}")
        content = read(path)
        require(len(re.findall(r"^```", content, re.M)) % 2 == 0,
                f"Unbalanced code fences: {path}")
        for target in re.findall(r"\[[^\]]*\]\(([^)]+)\)", content):
            if target.startswith(("https://", "http://", "mailto:")) or "#" not in target:
                continue
            relative, fragment = target.split("#", 1)
            linked = (ROOT / path).parent / urllib.parse.unquote(relative) if relative else ROOT / path
            require(linked.is_file(), f"Missing anchor target: {path} -> {target}")
            require(urllib.parse.unquote(fragment) in anchors(linked.read_text(encoding="utf-8")),
                    f"Broken heading anchor: {path} -> {target}")

    definitions = []
    for name in ("functional-requirements", "admin-requirements", "non-functional-requirements"):
        definitions += re.findall(REQ, read(f"docs/requirements/{name}.md"), re.M)
    trace = read("docs/requirements/traceability.md").split("## Phase 03 design trace\n", 1)[1]
    mapped = re.findall(REQ, trace, re.M)
    require(len(definitions) == len(set(definitions)) == 97, "Expected 97 unique requirement definitions")
    require(len(mapped) == len(set(mapped)) == 97 and set(mapped) == set(definitions),
            "Phase 03 requirement trace mismatch")
    # Keep original trace/source descriptions; allow only the appended phase section.
    original = git("show", f"{BASELINE}:docs/requirements/traceability.md").decode("utf-8")
    require(read("docs/requirements/traceability.md").startswith(original),
            "Original requirement evidence trace changed")
    questions = read("docs/requirements/open-questions.md")
    before, dispositions = questions.split("## Phase 03 disposition\n", 1)
    historical, current = dispositions.split("## Phase 03.5 disposition\n", 1)
    original_questions = re.findall(r"^\| (Q-[A-Z]+-\d{2}) /", before, re.M)
    question_rows = [r for r in table_rows(historical) if r and re.fullmatch(r"Q-[A-Z]+-\d{2}", r[0])]
    require(len(question_rows) == 23 and {r[0] for r in question_rows} == set(original_questions),
            "Question disposition coverage mismatch")
    classifications = [r[1] for r in question_rows]
    require(classifications.count("Blocking Phase 04") == 8
            and classifications.count("Blocking later feature") == 14
            and classifications.count("Non-blocking") == 1, "Question classification counts mismatch")
    current_rows = [r for r in table_rows(current) if r and re.fullmatch(r"Q-[A-Z]+-\d{2}", r[0])]
    require(len(current_rows) == len({r[0] for r in current_rows}) == 23
            and {r[0] for r in current_rows} == set(original_questions), "Current question coverage mismatch")
    for row in current_rows:
        require(len(row) == 4 and row[1].startswith(("Resolved", "Open"))
                and row[2] in "ABCDEF" and len(row[2]) == 1 and len(row[3]) > 40,
                f"Missing current question status/class/concrete consequence: {row}")
    question_counts = {c: sum(r[2] == c for r in current_rows) for c in "ABCDEF"}
    foundational_blockers = [r[0] for r in current_rows if r[2] in {"A", "B"}]
    readiness = "FAIL" if foundational_blockers else "PASS"
    decisions = re.findall(r"^\| (DC35-\d{2}) \|", read("docs/requirements/phase-03-5-decision-closure.md"), re.M)
    require(decisions == [f"DC35-{i:02}" for i in range(1, 11)], "Approved decision coverage mismatch")

    permissions = {r[0] for r in table_rows(read("docs/security/admin-permissions.md"))
                   if r and re.fullmatch(r"[a-z]+(?:\.[a-z]+)+", r[0])}
    require(permissions == APPROVED_PERMISSIONS and len(permissions) == len(APPROVED_PERMISSIONS),
            "The documented executable capability catalog must match APPROVED_PERMISSIONS")
    session_schema = json.loads(read("packages/api-contracts/openapi.json"))["components"]["schemas"][
        "SessionView"
    ]
    require(
        session_schema["properties"]["capabilities"]["maxItems"] == len(APPROVED_PERMISSIONS),
        "SessionView capability bound must match the executable capability catalog",
    )
    schema_names = {"ID", "SetQuantity"}
    for row in table_rows(read("docs/api/schemas.md")):
        for name in row[0].split(" / "):
            match = re.match(r"[A-Z][A-Za-z]+", name)
            if match:
                schema_names.add(match.group())
    operations = []
    route_keys = []
    for path in sorted(required):
        if not path.startswith(("docs/api/admin/", "docs/api/storefront/")):
            continue
        for row in table_rows(read(path)):
            if len(row) != 6 or not re.match(r"^(GET|POST|PUT|PATCH|DELETE) /", row[1]):
                continue
            op, route, permission, shapes, validation, retry = row
            require(re.fullmatch(r"[a-z]+(?:\.[a-z]+)+", op), f"Invalid operation ID: {path}: {op}")
            require("->" in shapes and validation and retry in {"-", "I", "IM"},
                    f"Incomplete operation contract: {op}")
            for side in shapes.split("->"):
                named_schema = re.match(r"[A-Z][A-Za-z]+", side.strip())
                if named_schema:
                    require(named_schema.group() in schema_names,
                            f"Undeclared request/response schema on {op}: {named_schema.group()}")
            if route.startswith("GET "):
                require(retry == "-", f"GET mutation semantics: {op}")
            else:
                require("I" in retry, f"Missing write idempotency: {op}")
            if path.startswith("docs/api/admin/") and not op.startswith("admin.identity."):
                require(all(p.strip() in permissions for p in permission.split(",")),
                        f"Unknown permission on {op}: {permission}")
            operations.append(op)
            prefix = "/admin" if path.startswith("docs/api/admin/") else ("/storefront" if path.endswith("/storefront/catalog.md") else "")
            method, suffix = route.split(" ", 1)
            route_keys.append((method, prefix + suffix))
    require(len(operations) == len(set(operations)), "Duplicate operation IDs")
    require(len(route_keys) == len(set(route_keys)), "Duplicate method/path contracts")
    require(len(operations) >= 125 and len(permissions) >= 35, "Incomplete API/capability catalog")
    for needed in ("admin.product.publish", "admin.product.readiness", "admin.price.change",
                   "admin.inventory.adjust", "admin.order.transition", "admin.payment.reverify",
                   "admin.staff.roles", "admin.media.finalize", "admin.seo.slug",
                   "checkout.submit", "payment.initiate", "storefront.search.products",
                   "admin.product.eligibility", "admin.pricing.policy", "admin.inventory.locations",
                   "admin.inventory.create", "admin.identity.challenge", "admin.identity.verify"):
        require(needed in operations, f"Missing critical operation {needed}")

    event_pattern = r"\b[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+\.v[1-9]\b"
    event_rows = [r for r in table_rows(read("docs/contracts/events.md")) if r and re.match(event_pattern, r[0])]
    events = [re.match(event_pattern, r[0]).group() for r in event_rows]
    require(len(events) == len(set(events)) >= 20, "Event catalog duplicates/missing coverage")
    used_events = set()
    for path in required:
        used_events.update(re.findall(event_pattern, read(path)))
    require(used_events <= set(events), f"Uncatalogued event types: {used_events - set(events)}")
    requirement_reference = (r"\b(?:ADMIN|NFR|CAT|PRICE|INV|PROMO|CART|CHECKOUT|CHK|ORDER|PAY|AUTH|CUST|"
                             r"CONT|CONTENT|SEO|SEARCH|STO|DISC|OWN|API)(?:-[A-Z0-9]+)*-\d{3}\b")
    for path in required:
        refs = set(re.findall(requirement_reference, read(path)))
        require(refs <= set(definitions), f"Unrecognized requirement reference in {path}: {refs - set(definitions)}")
    tables = [r[0].split(" /", 1)[0] for r in table_rows(read("docs/data/relational-model.md"))
              if r and re.match(r"^[a-z][a-z_]+ /", r[0])]
    require(len(tables) == len(set(tables)) >= 70, "Missing/duplicate relational table definitions")
    for needed in ("product", "sku", "price_timeline", "price_revision", "inventory_account",
                   "inventory_movement", "commerce_order", "order_item", "payment_attempt",
                   "outbox_event", "outbox_delivery", "consumer_receipt", "audit_log", "search_document",
                   "stock_location", "tax_classification", "product_sale_eligibility_history",
                   "identity_mfa_factor", "admin_grant_scope"):
        require(needed in tables, f"Missing important table {needed}")
    require(not any(t.startswith(("seller", "marketplace", "commission", "payout")) for t in tables),
            "V1 must not introduce marketplace tables")
    checks = re.findall(r"^\| (T03-\d{2}) \|", read("docs/testing/phase-03-task-checklist.md"), re.M)
    require(checks == [f"T03-{i:02}" for i in range(1, 25)], "24-check review coverage mismatch")
    require("**Overall Phase 03 status: FAIL" in read("docs/testing/phase-03-validation.md"),
            "Original Phase 03 historical result must be preserved")
    require(f"Phase 03 status: {readiness}" in read("docs/project-status.md"),
            "Project readiness disagrees with current A/B blockers")
    require(f"Phase 03 implementation readiness: {readiness}" in read("docs/testing/phase-03-validation.md"),
            "Post-closure revalidation disagrees with current A/B blockers")
    closure_checks = re.findall(r"^\| (C35-\d{2}) \|", read("docs/testing/phase-03-5-validation.md"), re.M)
    cases = re.findall(r"^\| (V35-\d{2}) \|", read("docs/testing/phase-03-5-contract-cases.md"), re.M)
    vectors = re.findall(r"^\| (M35-\d{2}) \|", read("docs/contracts/money.md"), re.M)
    require(closure_checks == [f"C35-{i:02}" for i in range(1, 24)], "23 closure checks missing")
    require(cases == [f"V35-{i:02}" for i in range(1, 25)], "24 pseudo-test cases missing")
    require(vectors == [f"M35-{i:02}" for i in range(1, 24)], "23 Money vectors missing")
    # Contract coverage assertions, not execution of application money/SQL/security behavior.
    for path, required_terms in {
        "docs/contracts/money.md": ("ROUND_HALF_UP", "numeric(38,0)", "consumer-price-v1", "IRR", "10"),
        "docs/data/relational-model.md": ("unique(sku_id,stock_location_id)", "sale_eligibility_status",
                                          "currency_code=IRR", "COLLATE", "proof_hash bytea?",
                                          "tax_classification_id uuid? FK tax_classification", "barcode text?"),
        "docs/domain/catalog.md": ("product-publish-v1", "price.required", "media.primary_required",
                                   "sku.active_required", "pending_review", "restricted", "rejected"),
        "docs/domain/tax.md": ("TaxPolicyUnresolved", "base_sellable", "not_calculated"),
        "docs/security/sessions.md": ("staff-session-v1", "TOTP", "ProvisionInitialStaff"),
        "docs/implementation/product-vertical-slice.md": ("/admin/inventory-accounts", "publish-readiness",
                                                         "consumerPayable=null", "Admin login"),
    }.items():
        require(all(term in read(path) for term in required_terms), f"Missing closure contract terms: {path}")

    protected = ["docs/architecture", "docs/decisions", "docs/discovery", "docs/seo", "docs/design",
                 "references/current-site", "references/design", ".gitignore",
                 "docs/requirements/functional-requirements.md", "docs/requirements/admin-requirements.md",
                 "docs/requirements/non-functional-requirements.md",
                 "references/external/phase-00-request.original.txt",
                 "references/external/phase-01-request.original.txt",
                 "references/external/phase-02-request.original.txt"]
    require(not git("diff", BASELINE, "--", *protected), "Protected architecture/ADR/evidence/requirements changed")
    digest = hashlib.sha256((ROOT / "references/external/phase-03-request.original.txt").read_bytes()).hexdigest()
    require(digest == "5345750f82be729d429080b77f36e26826ff1eee6f1731d499b6b1aa15c7c739", "Phase 03 source bytes changed")
    closure_source = "references/external/phase-03-5-request.original.txt"
    digest = hashlib.sha256((ROOT / closure_source).read_bytes()).hexdigest()
    require(digest == "918718a7a6e2af4b4dc9dfd21a9f2e6baf4adbc1431e13cf0faa7f6d53b17d5a",
            "Phase 03.5 approved source bytes changed")
    changed = set(git("diff", "--name-only", BASELINE, "-z").decode("utf-8").split("\0"))
    changed.update(git("ls-files", "--others", "--exclude-standard", "-z").decode("utf-8").split("\0"))
    changed.discard("")
    allowed = required | ALLOWED_EXISTING | {"scripts/validate-domain-contracts.py",
                                            "references/external/phase-03-request.original.txt", closure_source}
    require(changed <= allowed, f"Unexpected changed paths: {sorted(changed - allowed)}")
    for path in changed:
        if path.endswith((".md", ".py")):
            content = read(path)
            require(not any(line.endswith((" ", "\t")) for line in content.splitlines()),
                    f"Trailing whitespace in tracked/untracked file: {path}")
            require(content.endswith("\n"), f"Missing final newline: {path}")
    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(f"PASS offline: {len(required)} Phase 03/03.5 documents, 97 requirement mappings, 23 historical/current question dispositions, "
          f"{len(operations)} operations, {len(permissions)} capabilities, {len(events)} event schemas, "
          f"{len(tables)} conceptual tables, 24 original/23 closure checks, 24 pseudo-test cases, 23 Money vectors; "
          "links/anchors/whitespace and protected baseline verified.")
    print(f"Implementation readiness: {readiness}; question classes {question_counts}; "
          f"A/B blockers: {foundational_blockers}; no runtime verification claimed.")


if __name__ == "__main__":
    main()
