"""Offline Phase 06A handoff integrity, not visual approval or runtime validation.

This intake has zero approved sources. New design files deliberately fail until
their source records, coverage and evidence are reviewed. Historical validators
and immutable inputs keep their original scopes.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import urllib.parse

ROOT = Path(__file__).resolve().parents[1]
DESIGN_DOCS = (
    'source-of-truth design-manifest coverage screen-analysis design-token-analysis '
    'component-inventory component-state-matrix responsive-contract rtl-guidelines '
    'domain-ui-mapping api-ui-mapping design-conflicts missing-states '
    'accessibility-review seo-design-review current-vs-target-ui'
).split()
REQUIRED = [f'docs/design/{name}.md' for name in DESIGN_DOCS] + [
    'docs/implementation/design-implementation-plan.md',
    'docs/testing/visual-regression-strategy.md',
    'docs/testing/phase-06a-validation.md',
]
STOREFRONT = [
    'Global Header', 'Main Navigation', 'Mobile Navigation', 'Footer', 'Homepage',
    'Category / PLP', 'Search Entry', 'Search Suggestions', 'Search Results',
    'Product Detail', 'Cart', 'Checkout', 'Authentication', 'Account', 'Addresses',
    'Order History', 'Order Detail', 'Content / Blog', 'Static Pages', '404',
    'Error / Service Failure',
]
ADMIN = [
    'Admin Login', 'Navigation', 'Dashboard', 'Products List', 'Product Editor',
    'Brand Management', 'Category Management', 'SKU / Variant Editing',
    'Media Management', 'Pricing', 'Price History', 'Inventory',
    'Inventory Adjustment', 'Inventory History', 'SEO', 'Orders', 'Order Detail',
    'Customers', 'Users', 'Roles', 'Permissions', 'Audit Logs', 'Empty States',
    'Error States', 'Permission Denied',
]
SKIP = {'.git', 'node_modules', '.tools', '.local', '.next', 'dist', '.pnpm-store'}
VISUAL = {'.png', '.jpg', '.jpeg', '.webp', '.svg', '.pdf', '.fig', '.sketch',
          '.ai', '.xd', '.zip', '.gif', '.avif', '.bmp', '.tif', '.tiff', '.psd',
          '.eps', '.7z', '.rar', '.figma', '.drawio', '.excalidraw', '.pptx'}


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def read(name):
    return (ROOT / name).read_text(encoding='utf-8-sig')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def table_rows(text):
    return [[cell.strip() for cell in line.strip().strip('|').split('|')]
            for line in text.splitlines() if line.startswith('|')]


def headings(text):
    """GitHub-style anchors for the plain Markdown headings used in this repo."""
    found, counts = set(), {}
    for heading in re.findall(r'^#{1,6}\s+(.+?)\s*#*$', text, re.M):
        value = re.sub(r'<[^>]*>', '', heading).lower()
        value = re.sub(r'[^\w\-\s]', '', value).replace(' ', '-')
        count = counts.get(value, 0)
        counts[value] = count + 1
        found.add(value + (f'-{count}' if count else ''))
    found.update(re.findall(r'(?:id|name)=[\"\x27]([^\"\x27]+)', text))
    return found


def main():
    snapshot = json.loads(read('docs/testing/phase-06a-input-snapshot.json'))
    assert git('branch', '--show-current').decode().strip() == snapshot['branch']
    assert git('rev-parse', 'HEAD').decode().strip() == snapshot['baselineCommit'], \
        'Baseline changed: review/rebaseline explicitly; this task makes no commits'
    assert snapshot['initialGitStatus'] == 'clean'
    protected = snapshot['protectedFiles']
    assert len(protected) == len({row['path'] for row in protected}) == 391
    for row in protected:
        path = ROOT / row['path']
        assert path.is_file(), 'Missing protected input: ' + row['path']
        assert digest(path) == row['sha256'], 'Changed protected input: ' + row['path']
    # Git filter preservation for immutable docs/reference bytes, in bounded batches.
    originals = [row['path'] for row in protected
                 if row['path'].startswith(('docs/', 'references/'))]
    originals.append('docs/design/phase-06a-request.original.txt')
    for offset in range(0, len(originals), 80):
        paths = originals[offset:offset + 80]
        assert git('hash-object', '--', *paths) == git('hash-object', '--no-filters', '--', *paths), \
            'Git filtering would alter an immutable document/reference'
    assert digest(ROOT / 'docs/design/phase-06a-request.original.txt') == snapshot['briefSha256']

    names = set(git('ls-files', '--cached', '--others', '--exclude-standard', '-z')
                .decode().strip('\0').split('\0'))
    changed = set(git('diff', '--name-only', 'HEAD', '-z').decode().strip('\0').split('\0'))
    changed.update(git('ls-files', '--others', '--exclude-standard', '-z')
                   .decode().strip('\0').split('\0'))
    changed.discard('')
    allowed = set(snapshot['mutableExistingDocuments']) | set(REQUIRED) | {
        'docs/design/phase-06a-request.original.txt',
        'docs/testing/phase-06a-input-snapshot.json', 'scripts/validate-phase06a.py',
    }
    assert changed <= allowed, 'Out-of-scope changes: ' + repr(sorted(changed - allowed))
    for name in REQUIRED:
        assert name in names and len(read(name).strip()) > 100, 'Missing handoff document: ' + name

    links, anchors = 0, 0
    anchor_cache = {}
    for name in sorted(n for n in names if n.endswith('.md')):
        content = read(name)
        assert len(re.findall(r'^```', content, re.M)) % 2 == 0, 'Unclosed code fence: ' + name
        for target in re.findall(r'\[[^\]]*\]\(([^)]+)\)', content):
            target = target.strip('<>')
            parsed = urllib.parse.urlsplit(target)
            if parsed.scheme or target.startswith('//'):
                continue
            path = ((ROOT / name).parent / urllib.parse.unquote(parsed.path)).resolve() \
                if parsed.path else ROOT / name
            assert path.exists(), f'Broken local link: {name} -> {target}'
            links += 1
            if parsed.fragment and path.suffix == '.md':
                if path not in anchor_cache:
                    anchor_cache[path] = headings(path.read_text(encoding='utf-8-sig'))
                assert urllib.parse.unquote(parsed.fragment) in anchor_cache[path], \
                    f'Broken heading anchor: {name} -> {target}'
                anchors += 1
        if name in REQUIRED:
            # New handoff tables must keep one consistent width within each table.
            width = None
            for line in content.splitlines():
                if line.startswith('|'):
                    size = len(line.strip('|').split('|'))
                    assert width is None or width == size, 'Malformed table: ' + name
                    width = size
                else:
                    width = None
            assert all(line == line.rstrip() for line in content.splitlines()), \
                'Trailing whitespace: ' + name

    assert snapshot['approvedDesignSources'] == []
    manifest = read('docs/design/design-manifest.md')
    assert '**Approved design asset count: 0.' in manifest
    assert [p.relative_to(ROOT).as_posix() for p in (ROOT / 'references/design').rglob('*')
            if p.is_file()] == ['references/design/README.md'], 'New design intake requires review'
    local_images = {row['path']: row for row in snapshot['localSupportingImages']}
    candidates = set()
    for parent, dirs, files in os.walk(ROOT):
        dirs[:] = [directory for directory in dirs if directory not in SKIP]
        for filename in files:
            path = Path(parent) / filename
            if path.suffix.lower() in VISUAL:
                candidates.add(path.relative_to(ROOT).as_posix())
    assert candidates <= local_images.keys(), 'Uninventoried visual/archive: ' + repr(candidates - local_images.keys())
    for name, row in local_images.items():
        assert manifest.count('`' + name + '`') == 1, 'Missing/duplicate source record: ' + name
        path = ROOT / name
        if path.exists():
            assert digest(path) == row['sha256'], 'Supporting original changed: ' + name
            assert struct.unpack('>II', path.read_bytes()[16:24]) == (row['width'], row['height'])
        else:
            assert row['requiredInCheckout'] is False

    coverage = read('docs/design/coverage.md')
    sf, admin = coverage.split('## Storefront\n', 1)[1].split('## Admin / Backoffice', 1)
    for block, expected in [(sf, STOREFRONT), (admin, ADMIN)]:
        rows = [row for row in table_rows(block) if row[0] in expected]
        assert [row[0] for row in rows] == expected, 'Missing/duplicate coverage row'
        assert all(row[1:] == ['Missing', 'Missing', 'Unknown', 'Missing', 'Missing'] for row in rows)
    assert '**Admin Final Visual Design: Missing**' in coverage

    inventory = table_rows(read('docs/design/component-inventory.md'))[2:]
    assert len(inventory) == len({row[1] for row in inventory}) == 43
    states = table_rows(read('docs/design/component-state-matrix.md'))
    assert states[0][1:] == ['default', 'hover', 'focus-visible', 'active', 'pressed',
                            'selected', 'disabled', 'loading', 'error', 'success', 'empty']
    assert len(states[2:]) == 28
    assert all(len(row) == 12 and set(row[1:]) <= {'R', 'N', 'U'} for row in states[2:])

    contract = json.loads(read('packages/api-contracts/openapi.json'))
    operations = {op['operationId']: (method.upper(), path)
                  for path, item in contract['paths'].items()
                  for method, op in item.items()
                  if isinstance(op, dict) and 'operationId' in op
                  and not path.startswith('/api/v1/health/')}
    api_text = read('docs/design/api-ui-mapping.md')
    mapped = re.findall(r'^\| `(admin\.[^`]+|storefront\.[^`]+)` \| (\w+) \| `([^`]+)` \|$', api_text, re.M)
    assert len(mapped) == len(operations) == 67
    assert {op: (method, path) for op, method, path in mapped} == operations
    for op in re.findall(r'`((?:admin|storefront)\.[a-z.]+)`', read('docs/design/domain-ui-mapping.md')):
        assert op in operations, 'Nonexistent operation used as implemented: ' + op
    assert 'Ready for Production Design System: NO' in read('docs/testing/phase-06a-validation.md')
    assert 'Partial / Blocked' in read('docs/project-status.md')
    subprocess.run(['git', 'diff', '--check'], cwd=ROOT, check=True)
    print(f'PASS: {len(REQUIRED)} handoff documents; {links} local links/{anchors} anchors; '
          '21 Storefront + 25 Admin rows; 43 components/28 state rows; 67 API operations.')
    print(f'PASS: {len(protected)} protected tracked inputs; {len(originals)} Git-filter checks; '
          f'exact brief; {len(candidates)}/4 local supporting images present and preserved; '
          'zero uninventoried sources; runtime/dependencies unchanged; git diff --check.')
    print('READINESS: PARTIAL / NO - zero approved final visual sources. No runtime suite executed.')


if __name__ == '__main__':
    main()
