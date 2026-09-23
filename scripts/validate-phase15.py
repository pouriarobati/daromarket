"""Phase 15 staging smoke / recovery rehearsal scope and preservation gate."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
BASELINE = "ee4ea63"
ALLOWED = {
    "README.md",
    "package.json",
    "docs/project-status.md",
    "docs/implementation/design-implementation-plan.md",
    "docs/implementation/phase-15-staging-recovery.md",
    "docs/testing/phase-15-validation.md",
    "scripts/README.md",
    "scripts/validate-phase15.py",
    "scripts/foundation/run.mjs",
    "scripts/foundation/staging-smoke.mjs",
    "scripts/foundation/staging-smoke.test.mjs",
    "scripts/foundation/recovery-rehearsal.mjs",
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
        "pnpm-lock.yaml", "pnpm-workspace.yaml", "apps", "packages",
        "infrastructure", ".github", "eslint.config.mjs",
    ]
    drift = git("diff", "--name-only", BASELINE, "--", *frozen).decode().strip()
    assert not drift, "Frozen application/infrastructure drift: " + drift

    package = read("package.json")
    runner = read("scripts/foundation/run.mjs")
    smoke = read("scripts/foundation/staging-smoke.mjs")
    smoke_test = read("scripts/foundation/staging-smoke.test.mjs")
    recovery = read("scripts/foundation/recovery-rehearsal.mjs")

    assert '"staging:smoke"' in package
    assert '"recovery:rehearsal"' in package
    assert "task === 'staging:smoke'" in runner
    assert "task === 'recovery:rehearsal'" in runner


    for marker in [
        "DARO_STAGING_CONFIRM",
        "DARO_STAGING_PUBLIC_ORIGIN",
        "DARO_STAGING_API_ORIGIN",
        "DARO_STAGING_ADMIN_ORIGIN",
        "DARO_STAGING_SMOKE_AUTHORIZATION",
        "method: 'GET'",
        "X-Robots-Tag noindex",
        "/api/v1/health/live",
        "/api/v1/health/ready",
        "/sitemap_index.xml",
    ]:
        assert marker in smoke, marker
    assert "method: 'POST'" not in smoke
    assert "method: 'PUT'" not in smoke
    assert "method: 'DELETE'" not in smoke

    for marker in [
        "daromarket_test",
        "daromarket_rehearsal_",
        "pg_dump",
        "pg_restore",
        "--no-owner",
        "--no-privileges",
        "Critical row counts differ after restore",
        "drop database if exists",
        "finally",
    ]:
        assert marker in recovery, marker
    for forbidden in ["DARO_DB_URL", "DARO_MIGRATION_DB_URL", "production"]:
        assert forbidden not in recovery, forbidden

    assert "3/3" not in smoke_test  # tests should express behavior, not hard-code report counts
    assert "staging smoke verifies health" in smoke_test
    assert "fails closed" in smoke_test


    for name in [
        "docs/implementation/phase-15-staging-recovery.md",
        "docs/testing/phase-15-validation.md",
    ]:
        assert (ROOT / name).exists() and read(name).strip()

    subprocess.run(["git", "diff", "--check"], cwd=ROOT, check=True)
    print(
        f"PASS: Phase 15 scope; {len(changed)} changed paths; "
        "application/data/infrastructure/dependencies frozen."
    )
    print(
        "PASS: explicit GET-only staging smoke and isolated local/test dump-restore rehearsal tooling."
    )
    print(
        "LIMIT: actual staging deployment, provider PITR, production RPO/RTO and real-data migration remain gated."
    )


if __name__ == "__main__":
    main()
