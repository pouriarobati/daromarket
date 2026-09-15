"""Offline canonical design-specification validation; no runtime or visual approval.

This scope starts at the recovered-source checkout. Historical phase validators
and their snapshots remain unchanged. Uses Python's standard library only.
"""
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import urllib.parse
from xml.etree import ElementTree as ET
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
NS = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
DOCX = 'references/design/source/daromarket_redesign_project_definition_2026-09-10.docx'
MARKDOWN = 'references/design/spec/daromarket-redesign-project-definition.md'
TITLE = 'گزارش جامع بازطراحی و پیاده سازی دارومارکت'


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def read(name):
    return (ROOT / name).read_text(encoding='utf-8-sig')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def names(raw):
    return set(filter(None, raw.decode('utf-8').split('\0')))


def anchors(content):
    found, counts = set(), {}
    for heading in re.findall(r'^#{1,6}\s+(.+?)\s*#*$', content, re.M):
        value = re.sub(r'<[^>]*>', '', heading).lower()
        value = re.sub(r'[^\w\-\s]', '', value).replace(' ', '-')
        count = counts.get(value, 0)
        counts[value] = count + 1
        found.add(value + (f'-{count}' if count else ''))
    found.update(re.findall(r'(?:id|name)=[\"\x27]([^\"\x27]+)', content))
    return found


def normalize(value):
    # Formatting only: preserve letters, digits, values and punctuation otherwise.
    return re.sub(r'[\s*#|_\\<>\[\]`\-\u2022]+', '', value)


def source_fidelity():
    with ZipFile(ROOT / DOCX) as archive:
        tree = ET.fromstring(archive.read('word/document.xml'))
        paragraphs = [''.join(t.text or '' for t in p.findall('.//w:t', NS))
                      for p in tree.findall('.//w:p', NS)]
        assert len(tree.findall('.//w:tbl', NS)) == 33
        assert len(paragraphs) == 1332
        assert not tree.findall('.//w:ins', NS) and not tree.findall('.//w:del', NS)
        assert not [n for n in archive.namelist() if n.startswith('word/media/')]
    working = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', r'\1', read(MARKDOWN))
    working = normalize(re.sub(r'<[^>]+>', '', working))
    position, missing, matched = 0, [], 0
    for paragraph in paragraphs:
        value = normalize(paragraph)
        if not value:
            continue
        offset = working.find(value, position)
        if offset < 0:
            missing.append(paragraph)
        else:
            position = offset + len(value)
            matched += 1
    assert missing == [TITLE], 'Unexpected missing/reordered source paragraphs: ' + repr(missing)
    assert matched == 1291 and position == len(working)
    manifest = read('docs/design/design-manifest.md')
    assert TITLE in manifest and '1,291' in manifest and 'cover title' in manifest
    for name in [DOCX, MARKDOWN]:
        assert digest((ROOT / name).read_bytes()) in manifest
    return matched


def palette_contrast():
    colors = {}
    for line in read('docs/design/canonical-design-tokens.md').splitlines():
        cells = [c.strip() for c in line.strip('|').split('|')]
        if len(cells) == 3 and cells[0].startswith('color.'):
            colors[cells[0]] = cells[1]

    def resolve(key, seen=None):
        seen = set() if seen is None else seen
        assert key not in seen, 'Cyclic color token alias: ' + key
        seen.add(key)
        value = colors[key]
        return resolve(value, seen) if value.startswith('color.') else value

    def luminance(key):
        value = resolve(key)
        assert re.fullmatch(r'#[0-9A-F]{6}', value), 'Invalid palette value: ' + key
        rgb = [int(value[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        linear = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb]
        return sum(v * w for v, w in zip(linear, [0.2126, 0.7152, 0.0722]))

    def ratio(a, b):
        low, high = sorted([luminance(a), luminance(b)])
        return (high + 0.05) / (low + 0.05)

    surfaces = ['color.canvas', 'color.surface', 'color.surface-subtle']
    text_pairs = [(t, b) for t in ['color.text-primary', 'color.text-secondary', 'color.text-muted']
                  for b in surfaces]
    text_pairs += [('color.on-brand', b) for b in ['color.brand', 'color.brand-hover', 'color.brand-active']]
    text_pairs += [('color.brand', 'color.trust-surface'), ('color.discount', 'color.discount-surface'),
                   ('color.warning', 'color.warning-surface'), ('color.success', 'color.success-surface'),
                   ('color.danger', 'color.danger-surface')]
    control_pairs = [(a, b) for a in ['color.control-border', 'color.focus'] for b in surfaces]
    assert all(ratio(a, b) >= 4.5 for a, b in text_pairs), 'Insufficient recommended text contrast'
    assert all(ratio(a, b) >= 3 for a, b in control_pairs), 'Insufficient recommended control contrast'
    return min(ratio(a, b) for a, b in text_pairs), min(ratio(a, b) for a, b in control_pairs)


def main():
    snapshot = json.loads(read('docs/testing/phase-06a2-input-snapshot.json'))
    assert snapshot['initialGitStatus'] == 'clean'
    assert git('rev-parse', 'HEAD').decode().strip() == snapshot['baselineCommit']
    assert git('branch', '--show-current').decode().strip() == snapshot['branch']
    protected = snapshot['protectedFiles']
    assert len(protected) == len({r['path'] for r in protected}) == 399
    for row in protected:
        path = ROOT / row['path']
        assert path.is_file(), 'Missing input: ' + row['path']
        assert digest(path.read_bytes()) == row['sha256'], 'Changed protected input: ' + row['path']
    original_validation = (ROOT / 'docs/testing/phase-06a-validation.md').read_bytes()
    assert digest(original_validation[:snapshot['historicalValidationByteLength']]) == \
        snapshot['historicalValidationSha256'], 'Original Phase 06A validation was rewritten'
    assert digest((ROOT / 'docs/design/phase-06a2-request.original.txt').read_bytes()) == snapshot['briefSha256']

    allowed = set(snapshot['mutableExistingDocuments']) | set(snapshot['allowedNewFiles'])
    changed = names(git('diff', '--name-only', 'HEAD', '-z')) | \
        names(git('ls-files', '--others', '--exclude-standard', '-z'))
    assert changed <= allowed, 'Unauthorized changes: ' + repr(sorted(changed - allowed))
    assert not any(p.startswith(('apps/', 'packages/', 'infrastructure/')) for p in changed)
    assert not any('lock' in p or p.endswith('package.json') for p in changed)
    originals = [r['path'] for r in protected if r['path'].startswith(('docs/', 'references/'))]
    originals.append('docs/design/phase-06a2-request.original.txt')
    for start in range(0, len(originals), 80):
        batch = originals[start:start + 80]
        assert git('hash-object', '--', *batch) == git('hash-object', '--no-filters', '--', *batch), \
            'Git filters would alter source bytes'
    matched = source_fidelity()

    all_names = names(git('ls-files', '--cached', '--others', '--exclude-standard', '-z'))
    required = sorted(p for p in allowed if p.endswith('.md'))
    for name in required:
        assert name in all_names and len(read(name).strip()) > 100, 'Missing document: ' + name
    link_count, anchor_count, cache = 0, 0, {}
    for name in sorted(p for p in all_names if p.endswith('.md')):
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
            link_count += 1
            if parsed.fragment and path.suffix == '.md':
                if path not in cache:
                    cache[path] = anchors(path.read_text(encoding='utf-8-sig'))
                assert urllib.parse.unquote(parsed.fragment) in cache[path], \
                    f'Broken anchor: {name} -> {target}'
                anchor_count += 1
        if name in required:
            width = None
            for line in content.splitlines():
                if line.startswith('|'):
                    size = len(line.strip('|').split('|'))
                    assert width is None or size == width, 'Malformed table: ' + name
                    width = size
                else:
                    width = None
                assert line == line.rstrip(), 'Trailing whitespace: ' + name

    operations = {op['operationId']: (method.upper(), path)
                  for path, item in json.loads(read('packages/api-contracts/openapi.json'))['paths'].items()
                  for method, op in item.items()
                  if isinstance(op, dict) and 'operationId' in op and not path.startswith('/api/v1/health/')}
    mapped = re.findall(r'^\| `(admin\.[^`]+|storefront\.[^`]+)` \| (\w+) \| `([^`]+)` \|$',
                        read('docs/design/api-ui-mapping.md'), re.M)
    assert len(mapped) == len(operations) == 67
    assert {op: (method, path) for op, method, path in mapped} == operations

    component_spec = read('docs/design/canonical-component-spec.md')
    components = ('Container,Stack,Cluster,Grid,Header,Main Navigation,Mobile Navigation,Search Entry,'
                  'Breadcrumb,Footer,Button,IconButton,Input,SearchInput,Select,Checkbox,Radio,Switch,'
                  'ProductCard,ProductImage,Price,OriginalPrice,DiscountBadge,Availability,ProductMeta,'
                  'QuantitySelector,SortControl,FilterGroup,FilterChip,FilterDrawer,Pagination,Badge,'
                  'Tabs,Accordion,Alert,TrustBlock,Skeleton,EmptyState,ErrorState,Loading,Toast')
    for component in components.split(','):
        assert '| ' + component + ' |' in component_spec, 'Missing component row: ' + component
    tokens = read('docs/design/canonical-design-tokens.md')
    for required_text in ['Recommendation', 'Recovered Exact Value', 'Vazirmatn', '44', '48rem', '64rem', '80rem']:
        assert required_text in tokens
    for name in ['homepage', 'plp', 'pdp', 'storefront-shell', 'mobile-experience']:
        content = read('docs/design/' + name + '-spec.md')
        assert 'Recovered Requirement' in content and 'Recommendation' in content
    conflicts = read('docs/design/design-conflicts.md')
    for name in ['Medusa', 'Payload', 'Vendure', 'Redis', 'OpenSearch', 'DC35-10', 'product-publish-v1']:
        assert name in conflicts
    assert 'Admin Final Visual Design: Missing' in read('docs/design/admin-ux-principles.md')
    assert 'Complete after canonical specification recovery' in read('docs/project-status.md')
    report = read('docs/testing/phase-06a-validation.md')
    assert 'Phase 06A Status: PARTIAL' in report and '## Phase 06A.2 Revalidation' in report
    text_contrast, control_contrast = palette_contrast()
    subprocess.run(['git', 'diff', '--check'], cwd=ROOT, check=True)
    print(f'PASS: {len(required)} documentation files; {link_count} local links/{anchor_count} anchors; '
          'tables/fences/whitespace and canonical requirement/operation consistency.')
    print(f'PASS: {len(protected)} protected inputs; {len(originals)} Git-filter checks; source/brief hashes; '
          f'{matched} ordered DOCX paragraphs matched, sole documented cover-title omission.')
    print('PASS: original 06A PARTIAL validation prefix preserved; 67 API operations unchanged; '
          'runtime/dependencies/lockfile unchanged; authorized Git scope; git diff --check.')
    print(f'PASS: 17 recommended text palette pairs minimum {text_contrast:.2f}:1; '
          f'6 control/focus pairs minimum {control_contrast:.2f}:1 (source arithmetic only).')
    print('LIMIT: documentation integrity and specification readiness only; no runtime suite, '
          'rendered accessibility test or screenshot approval.')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
