"""Scoped offline UI-foundation/documentation gate; historical validators are unchanged.

Runtime checks are separate. This gate verifies preservation, exact canonical palette,
documentation links and the authorized Phase 06B change boundary using stdlib only.
"""
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import sys
import urllib.parse

ROOT = Path(__file__).resolve().parents[1]
BASELINE = 'dec7fb25a369bf0464c07dac1e5aedc1d3129cc1'
ALLOWED = {
    'AGENTS.md', 'README.md', 'docs/project-status.md',
    'docs/design/canonical-design-tokens.md',
    'docs/design/component-inventory.md',
    'docs/implementation/phase-06b-ui-foundation.md',
    'docs/implementation/phase-06b-request.original.txt',
    'docs/testing/phase-06b-validation.md',
    'docs/testing/phase-06b-checkpoint.json',
    'scripts/validate-phase06b.py',
    'scripts/foundation/test-storefront-ui.mjs',
    'apps/storefront/app/layout.tsx', 'apps/storefront/public/functional.css',
    'apps/storefront/tsconfig.json', 'apps/storefront/tsconfig.test.json',
    'apps/storefront/src/ui/tokens.css', 'apps/storefront/src/ui/foundations.css',
    'apps/storefront/src/ui/primitives.css', 'apps/storefront/src/ui/Button.tsx',
    'apps/storefront/src/ui/Fields.tsx', 'apps/storefront/src/ui/Feedback.tsx',
    'apps/storefront/test/ui.fixture.tsx', 'apps/storefront/test/ui.test.ts',
}


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def names(raw):
    return set(filter(None, raw.decode('utf-8').split('\0')))


def read(path):
    return (ROOT / path).read_text(encoding='utf-8-sig')


def main():
    checkpoint = json.loads(read('docs/testing/phase-06b-checkpoint.json'))
    assert checkpoint['baselineCommit'] == BASELINE
    git('cat-file', '-e', BASELINE + '^{commit}')
    changed = names(git('diff', '--name-only', BASELINE, '-z')) | names(
        git('ls-files', '--others', '--exclude-standard', '-z'))
    assert changed <= ALLOWED, 'Out-of-scope change: ' + repr(sorted(changed - ALLOWED))
    for name in ALLOWED:
        assert (ROOT / name).is_file(), 'Missing deliverable: ' + name
    protected = names(git('ls-tree', '-r', '--name-only', '-z', BASELINE)) - ALLOWED
    # Git diff proves all other runtime/package files; docs/references must also
    # retain original raw bytes, independently of Git's clean filters.
    originals = sorted(p for p in protected if p.startswith(('docs/', 'references/')))
    for start in range(0, len(originals), 80):
        batch = originals[start:start + 80]
        assert git('hash-object', '--', *batch) == git('hash-object', '--no-filters', '--', *batch), \
            'Git filters alter preserved source bytes'
    brief = ROOT / 'docs/implementation/phase-06b-request.original.txt'
    assert hashlib.sha256(brief.read_bytes()).hexdigest() == checkpoint['briefSha256']
    for name, expected in checkpoint['dependencySha256'].items():
        assert hashlib.sha256((ROOT / name).read_bytes()).hexdigest() == expected, name

    # Reuse pure source/anchor helpers; never invoke the historical scoped main().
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
            path = ((ROOT / name).parent / urllib.parse.unquote(parsed.path)).resolve() \
                if parsed.path else ROOT / name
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

    tokens = read('apps/storefront/src/ui/tokens.css')
    declarations = dict(re.findall(r'(--[\w-]+):\s*([^;]+);', tokens))
    palette_count = 0
    for line in read('docs/design/canonical-design-tokens.md').splitlines():
        cells = [cell.strip() for cell in line.strip('|').split('|')]
        if len(cells) == 3 and cells[0].startswith('color.') and cells[1].startswith(('#', 'color.')):
            token = '--' + cells[0].replace('.', '-')
            expected = 'var(--' + cells[1].replace('.', '-') + ')' if cells[1].startswith('color.') else cells[1]
            assert declarations[token].lower() == expected.lower(), token
            palette_count += 1
    assert palette_count == 27, palette_count
    for name in ['foundations.css', 'primitives.css']:
        css = read('apps/storefront/src/ui/' + name)
        assert not re.search(r'#[0-9a-fA-F]{3,8}\b|\brgba?\(', css), name
        assert not re.search(r'@media\s*\([^)]*(?:min|max)-width', css), name
    for name in ['Button.tsx', 'Fields.tsx', 'Feedback.tsx']:
        source = read('apps/storefront/src/ui/' + name)
        assert 'use client' not in source and 'fetch(' not in source, name
    subprocess.run(['git', 'diff', '--check'], cwd=ROOT, check=True)
    print(f'PASS: {len(protected)} protected baseline paths; {len(originals)} source/document filter checks; '
          f'{paragraphs} recovered source paragraphs; exact brief/dependency hashes.')
    print(f'PASS: {links} local documentation links/{anchors} anchors; tables/fences/whitespace; '
          f'{palette_count} exact canonical color tokens; UI server/CSS scope; git diff --check.')
    print('LIMIT: offline gate only; runtime/browser evidence is separately recorded in phase-06b-validation.md.')


if __name__ == '__main__':
    main()
