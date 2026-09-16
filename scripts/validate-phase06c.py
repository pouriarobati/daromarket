"""Phase 06C offline preservation/documentation gate. Runtime evidence is separate."""
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import sys
import urllib.parse

ROOT = Path(__file__).resolve().parents[1]
BASELINE = '9b8b6f6fff0e05d9826870de0ee2fbb603a9096d'
ALLOWED = {
    'AGENTS.md', 'README.md', 'docs/project-status.md',
    'docs/implementation/phase-06c-request.original.txt',
    'docs/implementation/phase-06c-storefront-shell.md',
    'docs/testing/phase-06c-validation.md',
    'scripts/validate-phase06c.py', 'scripts/foundation/test-storefront-shell.mjs',
    'scripts/foundation/e2e.mjs',
    'apps/storefront/app/layout.tsx', 'apps/storefront/app/page.tsx',
    'apps/storefront/app/[...segments]/page.tsx',
    'apps/storefront/app/not-found.tsx', 'apps/storefront/app/foundation/page.tsx',
    'apps/storefront/src/FoundationPage.tsx', 'apps/storefront/public/functional.css',
    'apps/storefront/src/shell/StorefrontShell.tsx', 'apps/storefront/src/shell/shell.css',
    'apps/storefront/test/shell.test.ts', 'apps/storefront/test/shell.fixture.tsx',
    'apps/storefront/test/foundation.test.ts',
}


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def names(value):
    return set(filter(None, value.decode('utf-8').split('\0')))


def read(name):
    return (ROOT / name).read_text(encoding='utf-8-sig')


def main():
    git('cat-file', '-e', BASELINE + '^{commit}')
    changed = names(git('diff', '--name-only', BASELINE, '-z')) | names(
        git('ls-files', '--others', '--exclude-standard', '-z'))
    assert changed <= ALLOWED, 'Out-of-scope: ' + repr(sorted(changed - ALLOWED))
    for name in ALLOWED:
        assert (ROOT / name).is_file(), 'Missing deliverable: ' + name
    protected = names(git('ls-tree', '-r', '--name-only', '-z', BASELINE)) - ALLOWED
    originals = sorted(p for p in protected if p.startswith(('docs/', 'references/')))
    for start in range(0, len(originals), 80):
        batch = originals[start:start + 80]
        assert git('hash-object', '--', *batch) == git('hash-object', '--no-filters', '--', *batch)
    brief_hash = hashlib.sha256((ROOT / 'docs/implementation/phase-06c-request.original.txt').read_bytes()).hexdigest()
    assert brief_hash == '6b83b5d13b0ff3e781ef7dd8d6527eb92167d9bd097e7aa159de6dfbd927cb0f'
    checkpoint = json.loads(read('docs/testing/phase-06b-checkpoint.json'))
    for name, expected in checkpoint['dependencySha256'].items():
        assert hashlib.sha256((ROOT / name).read_bytes()).hexdigest() == expected, name

    # Preserve catch-all business/SEO logic exactly apart from the wrapper/import.
    route_name = 'apps/storefront/app/[...segments]/page.tsx'
    previous = git('show', BASELINE + ':' + route_name).decode().replace('\r\n', '\n')
    current = read(route_name).replace("import { StorefrontShell } from '../../src/shell/StorefrontShell';\n", '')
    current = current.replace('<StorefrontShell currentPath={value.seo.path}>', '<main>').replace('</StorefrontShell>', '</main>')
    assert current == previous, 'Catch-all behavior changed beyond shell composition'
    # Existing broad E2E remains runnable with semantic main attributes; no assertion removed.
    e2e = 'scripts/foundation/e2e.mjs'
    previous = git('show', BASELINE + ':' + e2e).decode().replace('\r\n', '\n')
    assert read(e2e) == previous.replace('/<main>.*Daromarket foundation/', r'/<main\b[^>]*>.*Daromarket foundation/')
    for path in (ROOT / 'apps/storefront').glob('**/*.tsx'):
        if any(part in {'.next', '.test-build', 'node_modules'} for part in path.parts):
            continue
        assert not re.search(r'''["']use client["']''', path.read_text(encoding='utf-8-sig')), str(path)
    css = read('apps/storefront/src/shell/shell.css')
    assert not re.search(r'#[0-9a-fA-F]{3,8}\b|\brgba?\(', css), 'Local palette fork'
    assert re.findall(r'@media\s*\((?:min|max)-width:\s*([^)]*)\)', css) == ['64rem']

    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location('phase06a2', ROOT / 'scripts/validate-phase06a2.py')
    historical = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(historical)
    paragraphs = historical.source_fidelity()
    all_files = names(git('ls-files', '--cached', '--others', '--exclude-standard', '-z'))
    links = anchors = 0
    anchor_cache = {}
    for name in sorted(p for p in all_files if p.endswith('.md')):
        content = read(name)
        assert len(re.findall(r'^```', content, re.M)) % 2 == 0, name
        for target in re.findall(r'\[[^\]]*\]\(([^)]+)\)', content):
            parsed = urllib.parse.urlsplit(target.strip('<>'))
            if parsed.scheme or target.startswith('//'):
                continue
            path = ((ROOT / name).parent / urllib.parse.unquote(parsed.path)).resolve() if parsed.path else ROOT / name
            assert path.exists(), f'Broken link: {name} -> {target}'
            links += 1
            if parsed.fragment and path.suffix == '.md':
                if path not in anchor_cache:
                    anchor_cache[path] = historical.anchors(path.read_text(encoding='utf-8-sig'))
                assert urllib.parse.unquote(parsed.fragment) in anchor_cache[path], target
                anchors += 1
        if name in ALLOWED:
            width = None
            for line in content.splitlines():
                if line.startswith('|'):
                    size = len(line.strip('|').split('|'))
                    assert width is None or size == width, 'Malformed table: ' + name
                    width = size
                else:
                    width = None
                assert line == line.rstrip(), 'Trailing whitespace: ' + name
    subprocess.run(['git', 'diff', '--check'], cwd=ROOT, check=True)
    print(f'PASS: {len(protected)} protected baseline paths; {len(originals)} source/filter checks; {paragraphs} recovered paragraphs; brief/dependency hashes.')
    print(f'PASS: {links} local links/{anchors} anchors; shell scope, preserved route logic, zero client boundaries, token reuse, git diff --check.')
    print('LIMIT: offline scope/documentation gate; runtime/browser evidence is separately recorded in phase-06c-validation.md.')


if __name__ == '__main__':
    main()
