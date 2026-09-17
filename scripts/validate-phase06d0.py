"""Offline Phase 06D.0 documentation/contract gate; never executes application code."""
import hashlib
import importlib.util
import json
from pathlib import Path
import re
import subprocess
import sys
import urllib.parse

ROOT = Path(__file__).resolve().parents[1]
BASELINE = '92701253520a447c8bfe70f4f6acf087afcb0750'
ALLOWED = {
    'AGENTS.md', 'README.md', 'docs/project-status.md',
    'docs/product/product-discovery-contract.md',
    'docs/product/product-discovery-decision-matrix.md',
    'docs/decisions/design/0002-product-discovery-semantics.md',
    'docs/decisions/README.md',
    'docs/design/product-card-spec.md',
    'docs/design/canonical-component-spec.md',
    'docs/design/canonical-design-tokens.md',
    'docs/design/design-conflicts.md',
    'docs/implementation/design-implementation-plan.md',
    'docs/implementation/phase-06d0-request.original.txt',
    'docs/implementation/phase-06d0-correction.original.txt',
    'docs/testing/phase-06d0-validation.md',
    'scripts/validate-phase06d0.py',
}


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)


def names(raw):
    return set(filter(None, raw.decode('utf-8').split('\0')))


def read(name):
    return (ROOT / name).read_text(encoding='utf-8-sig')


def main():
    git('cat-file', '-e', BASELINE + '^{commit}')
    changed = names(git('diff', '--name-only', BASELINE, '-z')) | names(
        git('ls-files', '--others', '--exclude-standard', '-z'))
    assert changed <= ALLOWED, 'Out-of-scope changes: ' + repr(sorted(changed - ALLOWED))
    for name in ALLOWED:
        assert (ROOT / name).is_file(), 'Missing deliverable: ' + name
    protected = names(git('ls-tree', '-r', '--name-only', '-z', BASELINE)) - ALLOWED
    # Protected paths cannot change under Git normalization. Original sources also
    # must not rely on a clean filter that conceals changed on-disk bytes.
    originals = sorted(p for p in protected if p.startswith(('docs/', 'references/')))
    for start in range(0, len(originals), 80):
        batch = originals[start:start + 80]
        assert git('hash-object', '--', *batch) == git('hash-object', '--no-filters', '--', *batch)
    brief = ROOT / 'docs/implementation/phase-06d0-request.original.txt'
    assert hashlib.sha256(brief.read_bytes()).hexdigest() == (
        'f885ea9d1205535813a1a4dbce93a4005304819f8de32e561526858b3fadb203')
    correction = ROOT / 'docs/implementation/phase-06d0-correction.original.txt'
    assert hashlib.sha256(correction.read_bytes()).hexdigest() == (
        '5e79695a7ad1968fadd1a2de30aee878dc951787d2b5e960c6bb017d86db54ed')
    checkpoint = json.loads(read('docs/testing/phase-06b-checkpoint.json'))
    for name, expected in checkpoint['dependencySha256'].items():
        assert hashlib.sha256((ROOT / name).read_bytes()).hexdigest() == expected, name

    # Inspect the actual frozen OpenAPI JSON, not hypothetical design endpoints.
    api = json.loads(read('packages/api-contracts/openapi.json'))
    schemas = api['components']['schemas']
    assert set(schemas['ProductCard']['required']) == {'id', 'title', 'path', 'media', 'brand', 'offer'}
    assert schemas['CategoryPage']['properties']['items']['items']['$ref'].endswith('/ProductCard')
    offer = schemas['OfferView']['properties']
    assert set(offer['availability']['enum']) == {'available', 'unavailable', 'unknown'}
    assert offer['purchasable']['const'] is False
    assert offer['consumerPayable']['type'] == 'null'
    assert offer['priceBasis']['enum'] == ['base_sellable']
    assert schemas['Money']['properties']['currency']['enum'] == ['IRR']
    public_paths = {p for p in api['paths'] if '/storefront/' in p}
    assert public_paths == {
        '/api/v1/storefront/route', '/api/v1/storefront/navigation',
        '/api/v1/storefront/products/{id}', '/api/v1/storefront/categories/{id}/page',
    }

    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location('phase06a2', ROOT / 'scripts/validate-phase06a2.py')
    historical = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(historical)
    all_files = names(git('ls-files', '--cached', '--others', '--exclude-standard', '-z'))
    links = anchors = 0
    anchor_cache = {}
    for name in sorted(p for p in all_files if p.endswith('.md')):
        content = read(name)
        assert len(re.findall(r'^```', content, re.M)) % 2 == 0, 'Unclosed fence: ' + name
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
                assert urllib.parse.unquote(parsed.fragment) in anchor_cache[path], f'{name}: {target}'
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

    matrix = read('docs/product/product-discovery-decision-matrix.md')
    for heading in ['Topic', 'Current state', 'Founder/Product concern', 'Tech concern',
                    'Marketing/SEO concern', 'Sales concern', 'Decision', 'Owner', 'Deferred work']:
        assert heading in matrix, heading
    topics = {line.split('|')[1].strip() for line in matrix.splitlines() if line.startswith('|')}
    required_topics = {
        'ProductCard fields/input', 'Brand', 'Media', 'Price', 'Comparison and discount',
        'Availability', 'Zero stock', 'Badges', 'New', 'Bestseller', 'Popular', 'Featured',
        'Related', 'Alternative', 'Recommended', 'Ordering and offer selection',
        'ProductCard CTA', 'SEO', 'Analytics', 'Accessibility', 'Responsive/grid',
        'Admin implications', 'Missing/invalid data', 'Health content',
        'Hierarchy and variants', 'Product/SKU/publication',
        'Campaign/Special Offer/Exclusive', '06D/06E and shell boundary',
        'Money presentation utility', 'Canonical URL ownership',
    }
    assert required_topics <= topics, required_topics - topics
    report = read('docs/testing/phase-06d0-validation.md')
    assert set(re.findall(r'^\| T(\d{2}) \|', report, re.M)) == {f'{i:02}' for i in range(1, 32)}
    plan = read('docs/implementation/design-implementation-plan.md').split('## 06D - Product Discovery / ProductCard')[1].split('## 06E - PLP')[0]
    assert '06D has not started' in plan and 'final PLP belongs to 06E' in plan
    assert 'No prior-price strike or DiscountBadge' in plan
    # Regression checks for the human correction. These inspect documentation
    # only; they neither implement nor test a runtime money utility.
    contract = read('docs/product/product-discovery-contract.md')
    for phrase in [
        'IMPLEMENTATION PREREQUISITE / SHARED PRESENTATION UTILITY GAP',
        'Storefront money-presentation utility: GAP',
        'DATA CONTRACT SUFFICIENT / PASS',
        'Catalog owns Product identity and slug data',
        'Observed current backend fallback ordering',
        'not business-approved category ranking',
        'priceBasis=base_sellable',
        '1 Toman = 10 IRR',
        'P1 must be resolved before ProductCard price acceptance',
        'readiness becomes FAIL',
    ]:
        assert phrase in contract, 'Missing correction: ' + phrase
    assert 'no public IRR workaround' in plan
    assert 'M35-19' in plan and 'type-safe' in plan
    assert 'Money presentation utility' in matrix and 'Canonical URL ownership' in matrix
    withdrawn = [
        'preserve labelled IRR', 'retain labelled IRR', 'retain explicit IRR',
        'retain IRR now', 'retaining IRR is a safe B-class omission',
        'not a mandatory 06D change', 'simple-SKU, IRR, category discovery scope',
        'labelled exact IRR', 'preserve Persian-grouped exact IRR',
        'SEO owns canonical path', "Catalog's authoritative `updated_at DESC, id DESC`",
    ]
    for name in sorted(p for p in ALLOWED if p.endswith('.md')):
        content = plan if name == 'docs/implementation/design-implementation-plan.md' else read(name)
        for phrase in withdrawn:
            assert phrase.casefold() not in content.casefold(), f'Withdrawn rule: {name}: {phrase}'
    for name in ['AGENTS.md', 'README.md', 'docs/project-status.md']:
        content = read(name)
        assert '06D.0' in content and 'Complete (PASS)' in content, name
        if name == 'docs/project-status.md':
            assert '06D implementation has not started' in content, name
        else:
            assert 'validate-phase06d0' in content, name
    subprocess.run(['git', 'diff', '--check'], cwd=ROOT, check=True)
    print(f'PASS: {len(protected)} protected baseline paths; {len(originals)} source/filter checks; unchanged runtime and dependencies; both exact brief hashes.')
    print(f'PASS: {links} local links/{anchors} anchors; documentation tables/fences; {len(required_topics)} four-lens decisions; 31 task mappings; current OpenAPI inspection; git diff --check.')
    print('PASS: correction consistency; IRR data/Toman display and P1 acceptance gate; evidenced price basis; Catalog/URL ownership and observed fallback ranking; no withdrawn canonical IRR-display rule.')
    print('LIMIT: offline documentation/contract validation only; no runtime, browser, deployment or human approval claim.')


if __name__ == '__main__':
    main()
