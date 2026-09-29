"""Evergreen repository integrity checks.

Historical phase validators intentionally retain their original baselines and scopes.
This validator checks only invariants that remain valid for the current repository.
"""

from __future__ import annotations

import json
import pathlib
import re
import subprocess
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[1]
EXPECTED_APPS = {"api", "storefront", "admin"}
EXPECTED_PACKAGES = {"api-contracts", "api-client", "tooling"}
ALLOWED_API_PREFIXES = ("/api/v1/admin/", "/api/v1/storefront/", "/api/v1/health/")


def tracked_files() -> list[str]:
    output = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT)
    return [name for name in output.decode().split("\0") if name]


def validate_markdown(names: list[str]) -> tuple[int, int]:
    documents = 0
    links = 0
    for name in names:
        if not name.endswith(".md"):
            continue
        path = ROOT / name
        text = path.read_text("utf-8-sig")
        assert len(re.findall(r"^```", text, re.MULTILINE)) % 2 == 0, name
        documents += 1
        for target in re.findall(r"\[[^\]]*\]\(([^)]+)\)", text):
            target = target.strip("<>")
            parsed = urllib.parse.urlsplit(target)
            if parsed.scheme or target.startswith("#") or not parsed.path:
                continue
            resolved = (path.parent / urllib.parse.unquote(parsed.path)).resolve()
            assert resolved.exists(), f"{name} -> {target}"
            links += 1
    return documents, links


def validate_repository_shape() -> None:
    apps = {path.name for path in (ROOT / "apps").iterdir() if path.is_dir()}
    packages = {path.name for path in (ROOT / "packages").iterdir() if path.is_dir()}
    assert apps == EXPECTED_APPS, f"unexpected application roots: {sorted(apps)}"
    assert packages == EXPECTED_PACKAGES, f"unexpected package roots: {sorted(packages)}"


def validate_openapi() -> int:
    contract = json.loads((ROOT / "packages/api-contracts/openapi.json").read_text("utf-8"))
    paths = contract["paths"]
    invalid = [path for path in paths if not path.startswith(ALLOWED_API_PREFIXES)]
    assert not invalid, f"unexpected API namespaces: {invalid[:10]}"
    return len(paths)


def main() -> None:
    names = tracked_files()
    documents, links = validate_markdown(names)
    validate_repository_shape()
    api_paths = validate_openapi()
    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(
        "PASS repository integrity: "
        f"{documents} markdown documents, {links} local links, "
        f"{api_paths} versioned API paths, expected workspace roots and git diff checks"
    )


if __name__ == "__main__":
    main()
