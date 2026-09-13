"""Offline Phase 04 source preservation, documentation and foundation scope checks."""
import hashlib
import json
import pathlib
import re
import subprocess
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[1]
MUTABLE_NAVIGATION = {
    'AGENTS.md', 'README.md', 'docs/project-status.md', 'docs/decisions/README.md',
    'docs/testing/README.md', 'scripts/README.md', 'references/external/README.md',
}


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def main():
    snapshot = json.loads((ROOT / 'docs/testing/phase-04-input-snapshot.json').read_text('utf-8-sig'))
    preserved = 0
    for row in snapshot['files']:
        if row['path'] in MUTABLE_NAVIGATION:
            continue
        digest = hashlib.sha256((ROOT / row['path']).read_bytes()).hexdigest()
        require(digest == row['sha256'], 'Approved input changed: ' + row['path'])
        content = (ROOT / row['path']).read_bytes()
        filtered = subprocess.check_output(['git', 'hash-object', '--stdin', '--path=' + row['path']], input=content, cwd=ROOT)
        original = subprocess.check_output(['git', 'hash-object', '--stdin', '--no-filters'], input=content, cwd=ROOT)
        require(filtered == original, 'Git would change protected input bytes: ' + row['path'])
        preserved += 1
    source = ROOT / 'references/external/phase-04-request.original.txt'
    require(hashlib.sha256(source.read_bytes()).hexdigest() == snapshot['sourceSha256'], 'Original Phase 04 request changed')
    files = subprocess.check_output(['git', 'ls-files', '--cached', '--others', '--exclude-standard', '-z'], cwd=ROOT).decode().split('\0')
    links = 0
    for name in set(files):
        if not name.endswith('.md'):
            continue
        path = ROOT / name
        text = path.read_text('utf-8-sig')
        require(len(re.findall(r'^```', text, re.M)) % 2 == 0, 'Unbalanced fences: ' + name)
        for target in re.findall(r'\[[^\]]*\]\(([^)]+)\)', text):
            target = target.strip('<>')
            parsed = urllib.parse.urlsplit(target)
            if parsed.scheme or target.startswith('#'):
                continue
            local = (path.parent / urllib.parse.unquote(parsed.path)).resolve()
            require(local.exists(), 'Broken local link: ' + name + ' -> ' + target)
            links += 1
    require({p.name for p in (ROOT / 'apps').iterdir() if p.is_dir()} == {'api', 'admin', 'storefront'}, 'Unexpected application root')
    require({p.name for p in (ROOT / 'packages').iterdir() if p.is_dir()} == {'api-contracts', 'api-client', 'tooling'}, 'Unexpected shared package')
    contract = json.loads((ROOT / 'packages/api-contracts/openapi.json').read_text('utf-8'))
    require(set(contract['paths']) == {'/api/v1/health/live', '/api/v1/health/ready'}, 'Phase 04 technical-only API scope exceeded')
    migrations = list((ROOT / 'apps/api/migrations').glob('*.js'))
    require(not migrations, 'Phase 04 must not create a fake baseline or commerce migration')
    for name in ['.local/api.env', '.tools/manager/package.json', '.phase04-spike/credentials.json', 'node_modules/example']:
        require(subprocess.run(['git', 'check-ignore', '-q', name], cwd=ROOT).returncode == 0, 'Private/generated path is not ignored: ' + name)
    print(f'PASS: {preserved} protected inputs, original brief, {links} local links, technical scope and private-path exclusions')


if __name__ == '__main__':
    main()
