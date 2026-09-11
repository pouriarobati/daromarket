"""Offline Phase 02 architecture coverage/preservation checks; stdlib only, no network."""
import hashlib
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
BASELINE = "a43fd4c"
ARCHITECTURE = [
    "README", "system-context", "application-boundaries", "domain-architecture",
    "commerce-data-architecture", "storefront-seo-architecture", "search-cache-jobs",
    "media-architecture", "api-contracts", "security-architecture",
    "deployment-architecture", "technology-research", "technology-evaluation",
    "technology-stack", "target-architecture", "fitness-rules",
    "open-question-impact", "phase-03-input", "requirements-traceability",
]
ADR_SECTIONS = ["Context", "Decision", "Alternatives Considered", "Reasons",
                "Trade-offs", "Consequences", "Revisit When"]
REQ_PATTERN = r"^\| ([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-\d{3}) \|"


def require(value, message):
    if not value:
        raise AssertionError(message)


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def main():
    # Retain the complete Phase 01 offline evidence checks, explicitly allowing
    # this authorized phase to update architecture/ADRs/agent instructions.
    subprocess.run([sys.executable, "scripts/validate-discovery.py", "--phase-02"],
                   cwd=ROOT, check=True)
    for name in ARCHITECTURE:
        require(len(read(f"docs/architecture/{name}.md")) > 200,
                f"Missing/empty architecture document: {name}")

    adrs = sorted((ROOT / "docs/decisions").glob("[0-9][0-9][0-9][0-9]-*.md"))
    require([int(p.name[:4]) for p in adrs] == list(range(1, 21)),
            "Expected unique ADRs 0001 through 0020")
    for path in adrs:
        content = path.read_text(encoding="utf-8")
        for section in ADR_SECTIONS:
            require(f"## {section}\n" in content,
                    f"Missing ADR section {section}: {path.name}")
        require("Status:" in content, f"Missing ADR status: {path.name}")

    reqs = []
    for filename in ("functional-requirements", "admin-requirements", "non-functional-requirements"):
        reqs.extend(re.findall(REQ_PATTERN, read(f"docs/requirements/{filename}.md"), re.M))
    mapped = re.findall(REQ_PATTERN, read("docs/architecture/requirements-traceability.md"), re.M)
    require(len(reqs) == len(set(reqs)) == 97, "Requirement count/uniqueness mismatch")
    require(len(mapped) == len(set(mapped)) and set(mapped) == set(reqs),
            "Architecture requirement coverage mismatch")
    questions = set(re.findall(r"^\| (Q-[A-Z]+-\d{2})", read("docs/requirements/open-questions.md"), re.M))
    impacts = re.findall(r"^\| (Q-[A-Z]+-\d{2})", read("docs/architecture/open-question-impact.md"), re.M)
    require(len(questions) == 23 and len(impacts) == len(set(impacts)) and set(impacts) == questions,
            "Open-question impact coverage mismatch")
    tasks = re.findall(r"^\| (\d{2}) —", read("docs/testing/phase-02-task-checklist.md"), re.M)
    require(tasks == [f"{n:02}" for n in range(1, 42)], "41-task coverage mismatch")

    diagrams = 0
    for name in ARCHITECTURE:
        content = read(f"docs/architecture/{name}.md")
        require(len(re.findall(r"^```", content, re.M)) % 2 == 0,
                f"Unbalanced code fences: {name}")
        for body in re.findall(r"```mermaid\n(.*?)\n```", content, re.S):
            diagrams += 1
            require(body.lstrip().startswith(("flowchart ", "sequenceDiagram")),
                    f"Unexpected Mermaid diagram type: {name}")
            require(body.count('"') % 2 == 0, f"Unbalanced Mermaid labels: {name}")
    require(diagrams >= 6, "Missing requested architecture diagrams")

    source_hash = hashlib.sha256((ROOT / "references/external/phase-02-request.original.txt").read_bytes()).hexdigest()
    require(source_hash == "5383e6b04ec047ec9f67f1e4d8ec930defdb2ce6f0be4bbf6043bbd1bd2441a0",
            "Phase 02 original brief bytes changed")
    protected = [".gitignore", "docs/design", "docs/discovery", "docs/seo",
                 "references/design", "references/current-site",
                 "references/external/phase-00-request.original.txt",
                 "references/external/phase-01-request.original.txt",
                 "docs/requirements/functional-requirements.md",
                 "docs/requirements/non-functional-requirements.md",
                 "docs/requirements/admin-requirements.md",
                 "docs/testing/phase-01-validation.md", "docs/testing/phase-01-task-checklist.md"]
    require(not git("diff", BASELINE, "--", *protected),
            "Preserved requirements/design/discovery evidence changed")
    original_ownership = git("show", f"{BASELINE}:docs/decisions/0001-first-party-ownership.md").decode("utf-8")
    decision = original_ownership.split("## Decision\n", 1)[1].split("\n## ", 1)[0]
    require(decision in read("docs/decisions/0001-first-party-ownership.md"),
            "Approved ownership decision text changed")

    changed = set(git("diff", "--name-only", BASELINE, "-z").decode("utf-8").split("\0"))
    changed.update(git("ls-files", "--others", "--exclude-standard", "-z").decode("utf-8").split("\0"))
    changed.discard("")
    expected = {f"docs/architecture/{name}.md" for name in ARCHITECTURE}
    expected.update(str(p.relative_to(ROOT)).replace("\\", "/") for p in adrs)
    expected.update({"AGENTS.md", "README.md", "docs/current-state.md", "docs/project-status.md",
                     "docs/decisions/README.md", "docs/requirements/open-questions.md",
                     "docs/requirements/traceability.md", "docs/testing/README.md",
                     "docs/testing/phase-02-validation.md", "docs/testing/phase-02-task-checklist.md",
                     "references/external/README.md", "references/external/phase-02-request.original.txt",
                     "scripts/README.md", "scripts/validate-discovery.py", "scripts/validate-architecture.py",
                     "scripts/summarize-discovery.py"})
    require(changed <= expected, "Unexpected Phase 02 paths: " + ", ".join(sorted(changed - expected)))
    for filename in changed:
        path = ROOT / filename
        require(path.is_file(), f"Unexpected deletion: {filename}")
        require(path.suffix in {".md", ".txt", ".py"}, f"Unexpected artifact type: {filename}")
        if path.suffix == ".py":
            compile(path.read_text(encoding="utf-8"), str(path), "exec")

    secret_patterns = [r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----",
                       r"\bAKIA[0-9A-Z]{16}\b", r"\bgh[pousr]_[A-Za-z0-9]{30,}\b"]
    # Match only high-confidence credential forms and never print matched values.
    for filename in changed:
        text = read(filename)
        for pattern in secret_patterns:
            require(not re.search(pattern, text), f"Potential credential in {filename}")
    for path in ROOT.rglob("*"):
        if ".git" in path.parts or not path.is_file():
            continue
        require(path.name not in {"package.json", "pnpm-lock.yaml", "package-lock.json", "Dockerfile", "docker-compose.yml"},
                f"Unexpected application manifest/config: {path.relative_to(ROOT)}")
    require("Readiness: PASS" in read("docs/architecture/phase-03-input.md"),
            "Missing explicit Phase 03 readiness")
    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(f"PASS: {len(ARCHITECTURE)} architecture documents, {len(adrs)} ADRs, 41 tasks, "
          f"97 mapped requirements, 23 question impacts, {diagrams} Mermaid structures, "
          f"{len(changed)} expected changed/new files, original brief hash and protected evidence preserved.")
    print("Mermaid checks are structural only; no renderer, application build, migration or runtime tests were executed.")


if __name__ == "__main__":
    main()
