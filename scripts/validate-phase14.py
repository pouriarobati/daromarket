"""Phase 14 launch-preflight scope, preservation and blocker gate."""
from pathlib import Path
import json
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASELINE = "b283943"
ALLOWED = {
    "README.md",
    "package.json",
    "apps/api/src/config/security.ts",
    "apps/api/src/config/launch.ts",
    "apps/api/src/test/unit/foundation.test.ts",
    "apps/api/src/test/unit/preflight.test.ts",
    "docs/deployment/launch-blockers.json",
    "docs/implementation/design-implementation-plan.md",
    "docs/implementation/phase-14-launch-preflight.md",
    "docs/project-status.md",
    "docs/testing/phase-14-validation.md",
    "scripts/README.md",
    "scripts/foundation/launch-preflight.mjs",
    "scripts/foundation/launch-environment-preflight.mjs",
    "scripts/foundation/run.mjs",
    "scripts/validate-phase14.py",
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
        "pnpm-lock.yaml", "pnpm-workspace.yaml",
        "apps/admin", "apps/storefront", "packages", "infrastructure",
        "apps/api/migrations",
        "apps/api/src/modules", "apps/api/src/http", "apps/api/src/workflows",
    ]
    drift = git("diff", "--name-only", BASELINE, "--", *frozen).decode().strip()
    assert not drift, "Frozen runtime/domain surface drift: " + drift

    current_package = json.loads(read("package.json"))
    baseline_package = json.loads(git("show", BASELINE + ":package.json").decode())
    for key in ["packageManager", "engines", "dependencies", "devDependencies"]:
        assert current_package.get(key) == baseline_package.get(key), "Package dependency/runtime drift: " + key
    expected_scripts = dict(baseline_package['scripts'])
    expected_scripts["launch:preflight"] = "node scripts/foundation/run.mjs launch:preflight"
    assert current_package["scripts"] == expected_scripts, "Unexpected root script drift"
    blockers = json.loads(read("docs/deployment/launch-blockers.json"))
    assert blockers["schemaVersion"] == 2
    assert blockers["scope"] == "target-production-launch"
    question_text = read("docs/requirements/open-questions.md")
    class_d = set(re.findall(r"^\| (Q-[A-Z]+-[0-9]+) \| .* \| D \|", question_text, re.M))
    registered = {item["id"] for item in blockers["blockers"]}
    assert registered == class_d, f"Class-D registry mismatch: source={sorted(class_d)} registered={sorted(registered)}"
    assert len(registered) == 8
    assert all(item["class"] == "D" and item["state"] in {"resolved", "decision_pending", "evidence_pending"} for item in blockers["blockers"])
    unresolved = {item["id"] for item in blockers["blockers"] if item["state"] != "resolved"}
    assert unresolved == registered, 'Owner decisions alone do not close production-evidence gates'

    security = read("apps/api/src/config/security.ts")
    assert "lookupKey.equals(encryptionKey)" in security
    assert "DARO_IDENTITY_LOOKUP_KEY" in security and "DARO_IDENTITY_ENCRYPTION_KEY" in security

    env_preflight = read("apps/api/src/config/launch.ts")
    for marker in [
        "backend.environment !== 'production'",
        "backend.release === 'local'",
        "!backend.telemetry.enabled",
        "security.adminOrigin === security.publicOrigin",
        "DARO_MIGRATION_DB_URL_RUNTIME_FORBIDDEN",
    ]:
        assert marker in env_preflight, marker
    assert "process.env" not in env_preflight
    assert "import.meta" not in env_preflight
    cli = read("scripts/foundation/launch-environment-preflight.mjs")
    assert "validateLaunchEnvironment(process.env)" in cli
    assert "DARO_DB_URL" not in cli

    preflight = read("scripts/foundation/launch-preflight.mjs")
    for marker in [
        "target-production-launch",
        "Class-D questions",
        "node:24.21.0-bookworm-slim@sha256:",
        "Production images must run non-root",
        "redirectRows === 89",
        "--assert-launchable",
    ]:
        assert marker in preflight, marker
    static = subprocess.run(
        ["node", "scripts/foundation/launch-preflight.mjs"],
        cwd=ROOT, text=True, capture_output=True, check=False,
    )
    assert static.returncode == 0, static.stdout + static.stderr
    assert "8 unresolved of 8 registered Class-D gates" in static.stdout

    blocked = subprocess.run(
        ["node", "scripts/foundation/launch-preflight.mjs", "--assert-launchable"],
        cwd=ROOT, text=True, capture_output=True, check=False,
    )
    assert blocked.returncode != 0, "Launch assertion must remain blocked while Class-D gates are open"
    combined = blocked.stdout + blocked.stderr
    for blocker_id in sorted(unresolved):
        assert blocker_id in combined, blocker_id

    tests = read("apps/api/src/test/unit/preflight.test.ts")
    assert "production-safe synthetic configuration" in tests
    assert "fails closed on deployment-boundary violations" in tests

    for name in [
        "docs/implementation/phase-14-launch-preflight.md",
        "docs/testing/phase-14-validation.md",
    ]:
        assert (ROOT / name).exists() and read(name).strip()

    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(
        f"PASS: Phase 14 scope; {len(changed)} changed paths; commerce, Storefront, Admin, migrations and dependencies frozen."
    )
    print(
        "PASS: launch preflight static/environment contracts and distinct identity-key enforcement are present."
    )
    print("BLOCKED: target production launch still has 8 synchronized Class-D owner gates.")
    print("LIMIT: no production deployment, real secret/provider validation, migration execution or owner decision is claimed.")

if __name__ == "__main__":
    main()
